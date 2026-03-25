#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import { scoreReadme } from './scorer';
import { displayReport } from './display';
import { fetchReadme } from './fetcher';

const program = new Command();

program
  .name('readme-score')
  .description('Score any README.md for completeness and quality')
  .version('1.0.0')
  .argument('[target]', 'Path to README, directory, or GitHub owner/repo', '.')
  .option('-j, --json', 'Output results as JSON')
  .option('-q, --quiet', 'Only output the score number')
  .option('--no-suggestions', 'Hide improvement suggestions')
  .action(async (target: string, options: { json?: boolean; quiet?: boolean; suggestions?: boolean }) => {
    try {
      // Fetch README content
      if (!options.quiet) {
        console.log(chalk.gray(`\nFetching README from: ${target}...`));
      }

      const { content, source } = await fetchReadme(target);

      if (!content || content.trim().length === 0) {
        console.error(chalk.red('Error: README file is empty.'));
        process.exit(1);
      }

      // Score it
      const report = scoreReadme(content);

      // Output
      if (options.json) {
        console.log(JSON.stringify(report, null, 2));
      } else if (options.quiet) {
        const pct = Math.round((report.totalScore / report.maxTotal) * 100);
        console.log(pct);
      } else {
        displayReport(report, source);
      }

      // Exit with non-zero if score is below 50%
      const pct = Math.round((report.totalScore / report.maxTotal) * 100);
      if (pct < 50) {
        process.exit(1);
      }
    } catch (error: any) {
      console.error(chalk.red(`\nError: ${error.message}`));
      process.exit(1);
    }
  });

program.parse();
