import { Command } from "commander";
import chalk from "chalk";
import ora from "ora";
import { getProgram, getRegistryPda, getSubmissionPda } from "../utils/connection";

const STATUS = ["⏳ Pending", "✅ Accepted", "❌ Rejected"];

const program = new Command();

program
  .command("feed")
  .description("View the Hedral curated news feed")
  .option("-n, --limit <number>", "Number of items to show", "10")
  .option("-f, --filter <status>", "Filter by status: pending/accepted/rejected")
  .action(async (opts) => {
    const spinner = ora("Fetching feed...").start();

    try {
      const idl = require("../../target/idl/hedral.json");
      const prog = getProgram(idl);

      const registryPda = getRegistryPda();
      const registry = await prog.account.registry.fetch(registryPda);
      const total = registry.submissionCount.toNumber();

      if (total === 0) {
        spinner.info("No submissions yet.");
        return;
      }

      const limit = Math.min(parseInt(opts.limit), total);
      const submissions = [];

      for (let i = total - 1; i >= Math.max(0, total - limit); i--) {
        const pda = getSubmissionPda(i);
        try {
          const s = await prog.account.submission.fetch(pda);
          submissions.push({ index: i, ...s });
        } catch {}
      }

      // Filter
      let filtered = submissions;
      if (opts.filter) {
        const f = opts.filter.toLowerCase();
        const statusMap: any = { pending: 0, accepted: 1, rejected: 2 };
        if (statusMap[f] !== undefined) {
          filtered = submissions.filter((s) => s.status === statusMap[f]);
        }
      }

      spinner.stop();

      console.log("");
      console.log(chalk.bold.white("  HEDRAL FEED") + chalk.gray(`  (${total} total submissions)`));
      console.log(chalk.gray("  " + "─".repeat(60)));

      if (filtered.length === 0) {
        console.log(chalk.gray("  No items found."));
      }

      for (const s of filtered) {
        const status = STATUS[s.status] || "?";
        const age = Math.floor((Date.now() / 1000 - s.createdAt.toNumber()) / 60);
        const ageStr = age < 60 ? `${age}m ago` : `${Math.floor(age / 60)}h ago`;

        console.log("");
        console.log(`  ${chalk.cyan("#" + s.index)} ${chalk.bold(s.title)}`);
        console.log(`  ${chalk.gray(s.url)}`);
        console.log(
          `  ${status}  ${chalk.gray("·")} ` +
          `${chalk.green("▲ " + s.votesKeep.toString())} ${chalk.red("▼ " + s.votesRemove.toString())} ` +
          `${chalk.gray("·")} ${chalk.gray(ageStr)} ` +
          `${chalk.gray("·")} ${chalk.gray(s.source)}`
        );
      }

      console.log("");
      console.log(chalk.gray("  " + "─".repeat(60)));
      console.log(chalk.gray(`  Showing ${filtered.length} of ${total} submissions`));
      console.log("");
    } catch (e: any) {
      spinner.fail(chalk.red("Failed to fetch feed"));
      console.error(chalk.red(e.message));
      process.exit(1);
    }
  });

module.exports = program;
