#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import { getCommits, getFileChurn, getCompareCommits, isGitRepo } from './git';
import { renderHeatmap } from './heatmap';
import {
  getAuthorStats,
  getActivityStats,
  renderAuthorsTable,
  renderActivity,
  renderChurn,
  renderWordCloud,
  renderCompare,
} from './stats';
import {
  formatHeatmapJson,
  formatAuthorsJson,
  formatActivityJson,
  formatChurnJson,
  formatWordsJson,
  formatCompareJson,
} from './output';

const VERSION = '1.0.0';

const program = new Command();

program
  .name('commitviz')
  .description(
    chalk.bold.cyan('commitviz') +
      ' — Beautiful git commit activity visualizer for the terminal'
  )
  .version(VERSION);

function ensureGitRepo(): void {
  if (!isGitRepo()) {
    console.error(
      chalk.red('Error: Not a git repository. Run commitviz inside a git repo.')
    );
    process.exit(1);
  }
}

// Heatmap command
program
  .command('heatmap')
  .description('GitHub-style contribution heatmap')
  .option('--since <date>', 'Start date (e.g. 2026-01-01)')
  .option('--until <date>', 'End date')
  .option('--json', 'Output as JSON')
  .action((opts) => {
    ensureGitRepo();
    const commits = getCommits({ since: opts.since, until: opts.until });

    if (opts.json) {
      console.log(formatHeatmapJson(commits));
    } else {
      console.log(renderHeatmap(commits));
    }
  });

// Activity command
program
  .command('activity')
  .description('Commit frequency by hour and day of week')
  .option('--since <date>', 'Start date')
  .option('--until <date>', 'End date')
  .option('--json', 'Output as JSON')
  .action((opts) => {
    ensureGitRepo();
    const commits = getCommits({ since: opts.since, until: opts.until });
    const stats = getActivityStats(commits);

    if (opts.json) {
      console.log(formatActivityJson(stats));
    } else {
      console.log(renderActivity(stats));
    }
  });

// Authors command
program
  .command('authors')
  .description('Top contributors table')
  .option('--since <date>', 'Start date')
  .option('--until <date>', 'End date')
  .option('--json', 'Output as JSON')
  .action((opts) => {
    ensureGitRepo();
    const commits = getCommits({ since: opts.since, until: opts.until });
    const authors = getAuthorStats(commits);

    if (opts.json) {
      console.log(formatAuthorsJson(authors));
    } else {
      console.log(renderAuthorsTable(authors));
    }
  });

// Churn command
program
  .command('churn')
  .description('File churn analysis — most changed files')
  .option('--since <date>', 'Start date')
  .option('--until <date>', 'End date')
  .option('-n, --limit <number>', 'Number of files to show', '20')
  .option('--json', 'Output as JSON')
  .action((opts) => {
    ensureGitRepo();
    const files = getFileChurn({ since: opts.since, until: opts.until });

    if (opts.json) {
      console.log(formatChurnJson(files));
    } else {
      console.log(renderChurn(files, parseInt(opts.limit)));
    }
  });

// Words command
program
  .command('words')
  .description('Commit message word cloud — most common words')
  .option('--since <date>', 'Start date')
  .option('--until <date>', 'End date')
  .option('-n, --limit <number>', 'Number of words to show', '30')
  .option('--json', 'Output as JSON')
  .action((opts) => {
    ensureGitRepo();
    const commits = getCommits({ since: opts.since, until: opts.until });

    if (opts.json) {
      console.log(formatWordsJson(commits));
    } else {
      console.log(renderWordCloud(commits, parseInt(opts.limit)));
    }
  });

// Compare command
program
  .command('compare <range>')
  .description('Branch comparison stats (e.g. main..feature)')
  .option('--json', 'Output as JSON')
  .action((range: string, opts) => {
    ensureGitRepo();
    const commits = getCompareCommits(range);

    if (opts.json) {
      console.log(formatCompareJson(range, commits));
    } else {
      console.log(renderCompare(range, commits));
    }
  });

// Default: show help with a nice banner
if (process.argv.length <= 2) {
  console.log('');
  console.log(
    chalk.bold.cyan('  commitviz') +
      chalk.gray(' v' + VERSION) +
      chalk.white(' — Git commit activity visualizer')
  );
  console.log('');
  console.log(chalk.gray('  Commands:'));
  console.log(
    `    ${chalk.green('heatmap')}     GitHub-style contribution heatmap`
  );
  console.log(
    `    ${chalk.green('activity')}    Commit frequency by hour/day`
  );
  console.log(
    `    ${chalk.green('authors')}     Top contributors table`
  );
  console.log(
    `    ${chalk.green('churn')}       File churn analysis`
  );
  console.log(
    `    ${chalk.green('words')}       Commit message word cloud`
  );
  console.log(
    `    ${chalk.green('compare')}     Branch comparison stats`
  );
  console.log('');
  console.log(chalk.gray('  Options:'));
  console.log(`    ${chalk.yellow('--since')}     Filter by start date`);
  console.log(`    ${chalk.yellow('--until')}     Filter by end date`);
  console.log(`    ${chalk.yellow('--json')}      Output as JSON`);
  console.log('');
  console.log(
    chalk.gray('  Example: ') +
      chalk.white('commitviz heatmap --since 2026-01-01')
  );
  console.log('');
  process.exit(0);
}

program.parse();
