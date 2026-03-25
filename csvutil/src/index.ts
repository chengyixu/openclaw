#!/usr/bin/env node

import { Command } from 'commander';
import { viewCommand } from './commands/view';
import { filterCommand } from './commands/filter';
import { selectCommand } from './commands/select';
import { sortCommand } from './commands/sort';
import { statsCommand } from './commands/stats';
import { convertCommand } from './commands/convert';
import { headCommand, tailCommand } from './commands/head';
import { uniqueCommand } from './commands/unique';
import { joinCommand } from './commands/join';
import { countCommand } from './commands/count';

const program = new Command();

program
  .name('csvutil')
  .description('Swiss Army knife for CSV files in the terminal')
  .version('1.0.0');

// view
program
  .command('view [file]')
  .description('Pretty print CSV as a colored table')
  .action(viewCommand);

// filter
program
  .command('filter [file]')
  .description('Filter rows by condition')
  .requiredOption('--where <expression>', 'Filter expression (e.g. "age > 30", "status=active")')
  .option('--csv', 'Output as CSV instead of table')
  .action(filterCommand);

// select
program
  .command('select <columns> [file]')
  .description('Select specific columns (comma-separated)')
  .option('--csv', 'Output as CSV instead of table')
  .action((columns: string, file: string | undefined, options: { csv?: boolean }) => {
    // Commander may swap args if file comes before columns in piped mode
    selectCommand(file, columns, options);
  });

// sort
program
  .command('sort [file]')
  .description('Sort rows by a column')
  .requiredOption('--by <column>', 'Column to sort by')
  .option('--desc', 'Sort in descending order')
  .option('--csv', 'Output as CSV instead of table')
  .action(sortCommand);

// stats
program
  .command('stats [file]')
  .description('Show statistics per column (min, max, avg, count)')
  .action(statsCommand);

// convert
program
  .command('convert [file]')
  .description('Convert CSV to another format')
  .requiredOption('--to <format>', 'Output format: json, tsv, markdown, csv')
  .action(convertCommand);

// head
program
  .command('head [file]')
  .description('Show first N rows')
  .option('-n, --n <number>', 'Number of rows', '10')
  .option('--csv', 'Output as CSV instead of table')
  .action(headCommand);

// tail
program
  .command('tail [file]')
  .description('Show last N rows')
  .option('-n, --n <number>', 'Number of rows', '10')
  .option('--csv', 'Output as CSV instead of table')
  .action(tailCommand);

// unique
program
  .command('unique [file]')
  .description('Show unique values in a column')
  .requiredOption('--column <name>', 'Column to inspect')
  .option('--count', 'Show count for each value')
  .action(uniqueCommand);

// join
program
  .command('join <fileA> <fileB>')
  .description('Join two CSV files on a common column')
  .requiredOption('--on <column>', 'Column to join on')
  .option('--type <type>', 'Join type: inner, left, right, full', 'inner')
  .option('--csv', 'Output as CSV instead of table')
  .action(joinCommand);

// count
program
  .command('count [file]')
  .description('Count rows in CSV file')
  .action(countCommand);

program.parse();
