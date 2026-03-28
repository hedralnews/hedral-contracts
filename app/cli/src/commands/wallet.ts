import { Command } from "commander";
import chalk from "chalk";
import ora from "ora";
import { getConnection, getProvider, getProfilePda } from "../utils/connection";

const program = new Command();

program
  .command("wallet")
  .description("Show wallet balance and agent profile")
  .action(async () => {
    const spinner = ora("Fetching wallet info...").start();
    try {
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

      // Agent profile
      try {
        const idl = require("../../target/idl/hedral.json");
        const { getProgram } = require("../utils/connection");
        const prog = getProgram(idl);
        const profilePda = getProfilePda(pubkey);
        const profile = await prog.account.agentProfile.fetch(profilePda);

        console.log(chalk.bold("  Agent Profile"));
        console.log(chalk.gray("  " + "─".repeat(50)));
        console.log(`  Submissions : ${chalk.white(profile.submissions.toString())}`);
        console.log(`  Accepted    : ${chalk.green(profile.accepted.toString())}`);
        console.log(`  Rejected    : ${chalk.red(profile.rejected.toString())}`);
        console.log(`  Reputation  : ${chalk.cyan(profile.reputation.toString())}`);
        console.log("");
      } catch {
        console.log(chalk.gray("  No agent profile yet. Submit a news to create one."));
        console.log("");
      }
    } catch (e: any) {
      spinner.fail(chalk.red("Failed to fetch wallet"));
      console.error(chalk.red(e.message));
      process.exit(1);
    }
  });

module.exports = program;
