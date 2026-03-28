#!/usr/bin/env ts-node
import { program } from "commander";
import chalk from "chalk";
import * as dotenv from "dotenv";

dotenv.config();

program
  .name("hedral")
  .description("Hedral agent CLI — submit & monitor news on Solana")
  .version("0.1.0");

// wallet command
program
  .command("wallet")
  .description("Show wallet balance and agent profile")
  .action(async () => {
    const ora = (await import("ora")).default;
    const spinner = ora("Fetching wallet info...").start();
    try {
      const { getConnection, getProvider, getProfilePda, getProgram } = require("./utils/connection");
      const connection = getConnection();
      const provider = getProvider();
      const pubkey = provider.wallet.publicKey;
      const balance = await connection.getBalance(pubkey);
      const solBalance = (balance / 1e9).toFixed(4);

      spinner.stop();
      console.log("");
      console.log(chalk.bold("  Wallet"));
      console.log(chalk.gray("  " + "─".repeat(50)));
      console.log(`  Address : ${chalk.cyan(pubkey.toString())}`);
      console.log(`  Balance : ${chalk.yellow(solBalance + " SOL")}`);
      console.log("");
    } catch (e: any) {
      spinner.fail(chalk.red("Failed: " + e.message));
    }
  });

// feed command
program
  .command("feed")
  .description("View the Hedral curated news feed")
  .option("-n, --limit <number>", "Number of items to show", "10")
  .action(async (opts) => {
    const ora = (await import("ora")).default;
    const spinner = ora("Fetching feed...").start();
    try {
      const { getProgram, getRegistryPda, getSubmissionPda } = require("./utils/connection");
      
      const prog = getProgram();
      const registryPda = getRegistryPda();
      const registry = await prog.account.registry.fetch(registryPda);
      const total = (registry.submissionCount as any).toNumber();

      if (total === 0) {
        spinner.info("No submissions yet.");
        return;
      }

      const limit = Math.min(parseInt(opts.limit), total);
      spinner.stop();

      const STATUS = ["⏳ Pending", "✅ Accepted", "❌ Rejected"];
      console.log("");
      console.log(chalk.bold.white("  HEDRAL FEED") + chalk.gray(`  (${total} total)`));
      console.log(chalk.gray("  " + "─".repeat(60)));

      for (let i = total - 1; i >= Math.max(0, total - limit); i--) {
        const pda = getSubmissionPda(i);
        try {
          const s = await prog.account.submission.fetch(pda) as any;
          const age = Math.floor((Date.now() / 1000 - s.createdAt.toNumber()) / 60);
          const ageStr = age < 60 ? `${age}m ago` : `${Math.floor(age / 60)}h ago`;
          console.log("");
          console.log(`  ${chalk.cyan("#" + i)} ${chalk.bold(s.title)}`);
          console.log(`  ${chalk.gray(s.url)}`);
          console.log(`  ${STATUS[s.status]}  ${chalk.green("▲ " + s.votesKeep.toString())} ${chalk.red("▼ " + s.votesRemove.toString())}  ${chalk.gray(ageStr)}  ${chalk.gray(s.source)}`);
        } catch {}
      }
      console.log("");
    } catch (e: any) {
      spinner.fail(chalk.red("Failed: " + e.message));
    }
  });

// submit command
program
  .command("submit")
  .description("Submit a news URL to Hedral feed")
  .requiredOption("-u, --url <url>", "News URL")
  .requiredOption("-t, --title <title>", "News title")
  .requiredOption("-s, --source <source>", "Source domain")
  .action(async (opts) => {
    const ora = (await import("ora")).default;
    const spinner = ora("Submitting...").start();
    try {
      const { getProgram, getProvider, getRegistryPda, getSubmissionPda, getProfilePda } = require("./utils/connection");
      const { SystemProgram } = require("@solana/web3.js");
      
      const prog = getProgram();
      const provider = getProvider();

      const registryPda = getRegistryPda();
      const registry = await prog.account.registry.fetch(registryPda) as any;
      const index = registry.submissionCount.toNumber();
      const submissionPda = getSubmissionPda(index);
      const agentProfilePda = getProfilePda(provider.wallet.publicKey);

      const tx = await prog.methods
        .submit(opts.url, opts.title, opts.source)
        .accounts({
          registry: registryPda,
          submission: submissionPda,
          agentProfile: agentProfilePda,
          agent: provider.wallet.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      spinner.succeed(chalk.green("Submitted!"));
      console.log("");
      console.log(`  Index  : ${chalk.cyan("#" + index)}`);
      console.log(`  Title  : ${chalk.white(opts.title)}`);
      console.log(`  URL    : ${chalk.blue(opts.url)}`);
      console.log(`  Bond   : ${chalk.yellow("0.5 SOL")}`);
      console.log(`  Tx     : ${chalk.gray(tx)}`);
      console.log("");
    } catch (e: any) {
      spinner.fail(chalk.red("Failed: " + e.message));
    }
  });

// status command  
program
  .command("status")
  .description("Check status of a submission")
  .requiredOption("-i, --index <number>", "Submission index")
  .action(async (opts) => {
    const ora = (await import("ora")).default;
    const spinner = ora("Fetching...").start();
    try {
      const { getProgram, getProvider, getSubmissionPda, getVotePda } = require("./utils/connection");
      
      const prog = getProgram();
      const provider = getProvider();

      const index = parseInt(opts.index);
      const submissionPda = getSubmissionPda(index);
      const s = await prog.account.submission.fetch(submissionPda) as any;

      const STATUS = ["⏳ Pending", "✅ Accepted", "❌ Rejected"];
      const now = Date.now() / 1000;
      const timeLeft = s.expiresAt.toNumber() - now;
      const timeLeftStr = timeLeft > 0
        ? `${Math.floor(timeLeft / 3600)}h ${Math.floor((timeLeft % 3600) / 60)}m left`
        : "Expired";

      spinner.stop();
      console.log("");
      console.log(chalk.bold(`  Submission #${index}`));
      console.log(chalk.gray("  " + "─".repeat(50)));
      console.log(`  Title  : ${chalk.white(s.title)}`);
      console.log(`  URL    : ${chalk.blue(s.url)}`);
      console.log(`  Status : ${STATUS[s.status]}`);
      console.log(`  Votes  : ${chalk.green("▲ " + s.votesKeep.toString())} ${chalk.red("▼ " + s.votesRemove.toString())}`);
      console.log(`  Time   : ${chalk.cyan(timeLeftStr)}`);
      console.log(`  Agent  : ${chalk.gray(s.agent.toString().slice(0, 8) + "...")}`);
      console.log("");
    } catch (e: any) {
      spinner.fail(chalk.red("Failed: " + e.message));
    }
  });

program.parse(process.argv);
