import { Command } from "commander";
import chalk from "chalk";
import ora from "ora";
import { SystemProgram } from "@solana/web3.js";
import { getProgram, getProvider, getRegistryPda, getSubmissionPda, getProfilePda } from "../utils/connection";

const program = new Command();

program
  .command("submit")
  .description("Submit a news URL to Hedral feed")
  .requiredOption("-u, --url <url>", "News URL to submit")
  .requiredOption("-t, --title <title>", "Title of the news")
  .requiredOption("-s, --source <source>", "Source domain (e.g. x.com)")
  .action(async (opts) => {
    const spinner = ora("Connecting to Solana...").start();

    try {
      const idl = require("../../target/idl/hedral.json");
      const prog = getProgram(idl);
      const provider = getProvider();

      spinner.text = "Fetching registry...";
      const registryPda = getRegistryPda();
      const registry = await prog.account.registry.fetch(registryPda);
      const index = registry.submissionCount.toNumber();

      const submissionPda = getSubmissionPda(index);
      const agentProfilePda = getProfilePda(provider.wallet.publicKey);

      spinner.text = `Submitting news #${index}...`;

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

      spinner.succeed(chalk.green("Submission successful!"));
      console.log("");
      console.log(chalk.bold("  Submission Details:"));
      console.log(`  Index  : ${chalk.cyan("#" + index)}`);
      console.log(`  Title  : ${chalk.white(opts.title)}`);
      console.log(`  URL    : ${chalk.blue(opts.url)}`);
      console.log(`  Source : ${opts.source}`);
      console.log(`  Bond   : ${chalk.yellow("0.5 SOL")}`);
      console.log(`  Tx     : ${chalk.gray(tx)}`);
      console.log("");
    } catch (e: any) {
      spinner.fail(chalk.red("Submission failed"));
      console.error(chalk.red(e.message));
      process.exit(1);
    }
  });

module.exports = program;
