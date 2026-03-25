#!/usr/bin/env node
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const commander_1 = require("commander");
const log_1 = require("./commands/log");
const stats_1 = require("./commands/stats");
const files_1 = require("./commands/files");
const timeline_1 = require("./commands/timeline");
const branches_1 = require("./commands/branches");
const search_1 = require("./commands/search");
const program = new commander_1.Command();
program
    .name('gitlog-viz')
    .description('Beautiful git log visualization in the terminal')
    .version('1.0.0')
    .option('--since <date>', 'show commits after date (e.g. "2026-01-01")')
    .option('--until <date>', 'show commits before date (e.g. "2026-03-20")')
    .option('--format <type>', 'output format: table, json, oneline', 'table')
    .option('-n, --max-count <number>', 'limit number of commits', parseInt)
    .action((opts) => {
    (0, log_1.logCommand)({
        since: opts.since,
        until: opts.until,
        format: opts.format,
        maxCount: opts.maxCount,
    });
});
program
    .command('stats')
    .description('Show commit statistics — authors, day/hour heatmaps, activity')
    .action(() => {
    const opts = program.opts();
    (0, stats_1.statsCommand)({
        since: opts.since,
        until: opts.until,
        format: opts.format,
    });
});
program
    .command('files')
    .description('Show most changed files ranked by total changes')
    .option('-l, --limit <number>', 'number of files to show', parseInt)
    .action((cmdOpts) => {
    const opts = program.opts();
    (0, files_1.filesCommand)({
        since: opts.since,
        until: opts.until,
        format: opts.format,
        limit: cmdOpts.limit,
    });
});
program
    .command('timeline')
    .description('Show visual commit timeline by month and day')
    .action(() => {
    const opts = program.opts();
    (0, timeline_1.timelineCommand)({
        since: opts.since,
        until: opts.until,
        format: opts.format,
    });
});
program
    .command('branches')
    .description('Show all branches with merge points and graph')
    .action(() => {
    const opts = program.opts();
    (0, branches_1.branchesCommand)({
        format: opts.format,
    });
});
program
    .command('search <query>')
    .description('Search commits by message')
    .action((query) => {
    const opts = program.opts();
    (0, search_1.searchCommand)(query, {
        since: opts.since,
        until: opts.until,
        format: opts.format,
        maxCount: opts.maxCount,
    });
});
program.parse();
//# sourceMappingURL=index.js.map