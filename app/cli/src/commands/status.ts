import { Command } from "commander";
import chalk from "chalk";
import ora from "ora";
import { getProgram, getProvider, getSubmissionPda, getProfilePda, getVotePda } from "../utils/connection";

const STATUS = ["⏳ Pending", "✅ Accepted", "❌ Rejected"];
const program = new Command();

program
  .command("status")
  .description("Check status of a submission")
  .requiredOption("-i, --index <number>", "Submission index")
  .action(async (opts) => {
    const spinner = ora("Fetching submission...").start();
    try {
      const idl = require("../../target/idl/hedral.json");
      const prog = getProgram(idl);
      const provider = getProvider();

      const index = parseInt(opts.index);
      const submissionPda = getSubmissionPda(index);
      const s = await prog.account.submission.fetch(submissionPda);

      const now = Date.now() / 1000;
      const timeLeft = s.expiresAt.toNumber() - now;
      const timeLeftStr = timeLeft > 0
        ? `${Math.floor(timeLeft / 3600)}h ${Math.floor((timeLeft % 3600) / 60)}m left`
        : "Expired";

      spinner.stop();
      console.log("");
      console.log(chalk.bold(`  Submission #${index}`));
      console.log(chalk.gray("  " + "─".repeat(50)));
      console.log(`  Title   : ${chalk.white(s.title)}`);
      console.log(`  URL     : ${chalk.blue(s.url)}`);
      console.log(`  Source  : ${s.source}`);
      console.log(`  Status  : ${STATUS[s.status]}`);
      console.log(`  Agent   : ${chalk.gray(s.agent.toString().slice(0, 8) + "...")}`);
      console.log(`  Bond    : ${chalk.yellow(s.bond.toString())} lamports`);
      console.log(`  Votes   : ${chalk.green("▲ " + s.votesKeep.toString())} ${chalk.red("▼ " + s.votesRemove.toString())}`);
      console.log(`  Time    : ${chalk.cyan(timeLeftStr)}`);
      console.log("");

      // Check if current wallet has voted
      try {
        const votePda = getVotePda(submissionPda, provider.wallet.publicKey);
        const vote = await prog.account.voteRecord.fetch(votePda);
        console.log(`  Your vote : ${vote.choice === 0 ? chalk.green("Keep") : chalk.red("Remove")}`);
        console.log(`  Claimed   : ${vote.claimed ? chalk.green("Yes") : chalk.gray("No")}`);
      } catch {
        console.log(`  Your vote : ${chalk.gray("Not voted")}`);
      }
      console.log("");
    } catch (e: any) {
      spinner.fail(chalk.red("Failed to fetch submission"));
      console.error(chalk.red(e.message));
      process.exit(1);
    }
  });

module.exports = program;
