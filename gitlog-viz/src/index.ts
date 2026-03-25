#!/usr/bin/env node

import { Command } from 'commander';
import { logCommand } from './commands/log';
import { statsCommand } from './commands/stats';
import { filesCommand } from './commands/files';
import { timelineCommand } from './commands/timeline';
import { branchesCommand } from './commands/branches';
import { searchCommand } from './commands/search';
import { OutputFormat } from './formatters';

const program = new Command();

program
  .name('gitlog-viz')
  .description('Beautiful git log visualization in the terminal')
  .version('1.0.0')
  .option('--since <date>', 'show commits after date (e.g. "2026-01-01")')
  .option('--until <date>', 'show commits before date (e.g. "2026-03-20")')
  .option('--format <type>', 'output format: table, json, oneline', 'table')
  .option('-n, --max-count <number>', 'limit number of commits', parseInt)
  .action((opts) => {
    logCommand({
      since: opts.since,
      until: opts.until,
      format: opts.format as OutputFormat,
      maxCount: opts.maxCount,
    });
  });

program
  .command('stats')
  .description('Show commit statistics — authors, day/hour heatmaps, activity')
  .action(() => {
    const opts = program.opts();
    statsCommand({
      since: opts.since,
      until: opts.until,
      format: opts.format as OutputFormat,
    });
  });

program
  .command('files')
  .description('Show most changed files ranked by total changes')
  .option('-l, --limit <number>', 'number of files to show', parseInt)
  .action((cmdOpts) => {
    const opts = program.opts();
    filesCommand({
      since: opts.since,
      until: opts.until,
      format: opts.format as OutputFormat,
      limit: cmdOpts.limit,
    });
  });

program
  .command('timeline')
  .description('Show visual commit timeline by month and day')
  .action(() => {
    const opts = program.opts();
    timelineCommand({
      since: opts.since,
      until: opts.until,
      format: opts.format as OutputFormat,
    });
  });

program
  .command('branches')
  .description('Show all branches with merge points and graph')
  .action(() => {
    const opts = program.opts();
    branchesCommand({
      format: opts.format as OutputFormat,
    });
  });

program
  .command('search <query>')
  .description('Search commits by message')
  .action((query: string) => {
    const opts = program.opts();
    searchCommand(query, {
      since: opts.since,
      until: opts.until,
      format: opts.format as OutputFormat,
      maxCount: opts.maxCount,
    });
  });

program.parse();
