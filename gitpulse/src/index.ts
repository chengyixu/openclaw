#!/usr/bin/env node

import { Command } from "commander";
import ora from "ora";
import chalk from "chalk";
import { generatePulseReport } from "./analysis";
import { displayReport, displayCompact } from "./display";

const program = new Command();

program
  .name("gitpulse")
  .description(
    "Instant health check for any GitHub repo. Get activity scores, bus factor, health metrics, and a verdict."
  )
  .version("1.0.0")
  .argument("<repo>", 'GitHub repo in "owner/repo" format (e.g., facebook/react)')
  .option("--compact", "Show one-line compact output")
  .option("--json", "Output raw JSON data")
  .action(async (repoArg: string, options: { compact?: boolean; json?: boolean }) => {
    // Parse owner/repo
    const parts = repoArg.replace(/^https?:\/\/github\.com\//, "").replace(/\/$/, "").split("/");
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      console.error(
        chalk.red('Error: Please provide a repo in "owner/repo" format.')
      );
      console.error(chalk.gray("  Example: gitpulse facebook/react"));
      process.exit(1);
    }

    const [owner, repo] = parts;
    const spinner = ora({
      text: `Analyzing ${owner}/${repo}...`,
      color: "cyan",
    }).start();

    try {
      const report = await generatePulseReport(owner, repo);
      spinner.stop();

      if (options.json) {
        console.log(JSON.stringify(report, null, 2));
      } else if (options.compact) {
        displayCompact(report);
      } else {
        displayReport(report);
      }
    } catch (err: unknown) {
      spinner.fail(chalk.red("Analysis failed"));
      if (err instanceof Error) {
        console.error(chalk.red(`  ${err.message}`));
      }
      if (
        err instanceof Error &&
        err.message.includes("rate limit")
      ) {
        console.error(
          chalk.yellow(
            "\n  Set GITHUB_TOKEN or GH_TOKEN environment variable for 5000 requests/hr."
          )
        );
      }
      process.exit(1);
    }
  });

program.parse();
