#!/usr/bin/env node
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const commander_1 = require("commander");
const view_1 = require("./commands/view");
const filter_1 = require("./commands/filter");
const select_1 = require("./commands/select");
const sort_1 = require("./commands/sort");
const stats_1 = require("./commands/stats");
const convert_1 = require("./commands/convert");
const head_1 = require("./commands/head");
const unique_1 = require("./commands/unique");
const join_1 = require("./commands/join");
const count_1 = require("./commands/count");
const program = new commander_1.Command();
program
    .name('csvutil')
    .description('Swiss Army knife for CSV files in the terminal')
    .version('1.0.0');
// view
program
    .command('view [file]')
    .description('Pretty print CSV as a colored table')
    .action(view_1.viewCommand);
// filter
program
    .command('filter [file]')
    .description('Filter rows by condition')
    .requiredOption('--where <expression>', 'Filter expression (e.g. "age > 30", "status=active")')
    .option('--csv', 'Output as CSV instead of table')
    .action(filter_1.filterCommand);
// select
program
    .command('select <columns> [file]')
    .description('Select specific columns (comma-separated)')
    .option('--csv', 'Output as CSV instead of table')
    .action((columns, file, options) => {
    // Commander may swap args if file comes before columns in piped mode
    (0, select_1.selectCommand)(file, columns, options);
});
// sort
program
    .command('sort [file]')
    .description('Sort rows by a column')
    .requiredOption('--by <column>', 'Column to sort by')
    .option('--desc', 'Sort in descending order')
    .option('--csv', 'Output as CSV instead of table')
    .action(sort_1.sortCommand);
// stats
program
    .command('stats [file]')
    .description('Show statistics per column (min, max, avg, count)')
    .action(stats_1.statsCommand);
// convert
program
    .command('convert [file]')
    .description('Convert CSV to another format')
    .requiredOption('--to <format>', 'Output format: json, tsv, markdown, csv')
    .action(convert_1.convertCommand);
// head
program
    .command('head [file]')
    .description('Show first N rows')
    .option('-n, --n <number>', 'Number of rows', '10')
    .option('--csv', 'Output as CSV instead of table')
    .action(head_1.headCommand);
// tail
program
    .command('tail [file]')
    .description('Show last N rows')
    .option('-n, --n <number>', 'Number of rows', '10')
    .option('--csv', 'Output as CSV instead of table')
    .action(head_1.tailCommand);
// unique
program
    .command('unique [file]')
    .description('Show unique values in a column')
    .requiredOption('--column <name>', 'Column to inspect')
    .option('--count', 'Show count for each value')
    .action(unique_1.uniqueCommand);
// join
program
    .command('join <fileA> <fileB>')
    .description('Join two CSV files on a common column')
    .requiredOption('--on <column>', 'Column to join on')
    .option('--type <type>', 'Join type: inner, left, right, full', 'inner')
    .option('--csv', 'Output as CSV instead of table')
    .action(join_1.joinCommand);
// count
program
    .command('count [file]')
    .description('Count rows in CSV file')
    .action(count_1.countCommand);
program.parse();
//# sourceMappingURL=index.js.map