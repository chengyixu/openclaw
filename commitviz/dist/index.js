#!/usr/bin/env node
"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const commander_1 = require("commander");
const chalk_1 = __importDefault(require("chalk"));
const git_1 = require("./git");
const heatmap_1 = require("./heatmap");
const stats_1 = require("./stats");
const output_1 = require("./output");
const VERSION = '1.0.0';
const program = new commander_1.Command();
program
    .name('commitviz')
    .description(chalk_1.default.bold.cyan('commitviz') +
    ' — Beautiful git commit activity visualizer for the terminal')
    .version(VERSION);
function ensureGitRepo() {
    if (!(0, git_1.isGitRepo)()) {
        console.error(chalk_1.default.red('Error: Not a git repository. Run commitviz inside a git repo.'));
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
    const commits = (0, git_1.getCommits)({ since: opts.since, until: opts.until });
    if (opts.json) {
        console.log((0, output_1.formatHeatmapJson)(commits));
    }
    else {
        console.log((0, heatmap_1.renderHeatmap)(commits));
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
    const commits = (0, git_1.getCommits)({ since: opts.since, until: opts.until });
    const stats = (0, stats_1.getActivityStats)(commits);
    if (opts.json) {
        console.log((0, output_1.formatActivityJson)(stats));
    }
    else {
        console.log((0, stats_1.renderActivity)(stats));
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
    const commits = (0, git_1.getCommits)({ since: opts.since, until: opts.until });
    const authors = (0, stats_1.getAuthorStats)(commits);
    if (opts.json) {
        console.log((0, output_1.formatAuthorsJson)(authors));
    }
    else {
        console.log((0, stats_1.renderAuthorsTable)(authors));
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
    const files = (0, git_1.getFileChurn)({ since: opts.since, until: opts.until });
    if (opts.json) {
        console.log((0, output_1.formatChurnJson)(files));
    }
    else {
        console.log((0, stats_1.renderChurn)(files, parseInt(opts.limit)));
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
    const commits = (0, git_1.getCommits)({ since: opts.since, until: opts.until });
    if (opts.json) {
        console.log((0, output_1.formatWordsJson)(commits));
    }
    else {
        console.log((0, stats_1.renderWordCloud)(commits, parseInt(opts.limit)));
    }
});
// Compare command
program
    .command('compare <range>')
    .description('Branch comparison stats (e.g. main..feature)')
    .option('--json', 'Output as JSON')
    .action((range, opts) => {
    ensureGitRepo();
    const commits = (0, git_1.getCompareCommits)(range);
    if (opts.json) {
        console.log((0, output_1.formatCompareJson)(range, commits));
    }
    else {
        console.log((0, stats_1.renderCompare)(range, commits));
    }
});
// Default: show help with a nice banner
if (process.argv.length <= 2) {
    console.log('');
    console.log(chalk_1.default.bold.cyan('  commitviz') +
        chalk_1.default.gray(' v' + VERSION) +
        chalk_1.default.white(' — Git commit activity visualizer'));
    console.log('');
    console.log(chalk_1.default.gray('  Commands:'));
    console.log(`    ${chalk_1.default.green('heatmap')}     GitHub-style contribution heatmap`);
    console.log(`    ${chalk_1.default.green('activity')}    Commit frequency by hour/day`);
    console.log(`    ${chalk_1.default.green('authors')}     Top contributors table`);
    console.log(`    ${chalk_1.default.green('churn')}       File churn analysis`);
    console.log(`    ${chalk_1.default.green('words')}       Commit message word cloud`);
    console.log(`    ${chalk_1.default.green('compare')}     Branch comparison stats`);
    console.log('');
    console.log(chalk_1.default.gray('  Options:'));
    console.log(`    ${chalk_1.default.yellow('--since')}     Filter by start date`);
    console.log(`    ${chalk_1.default.yellow('--until')}     Filter by end date`);
    console.log(`    ${chalk_1.default.yellow('--json')}      Output as JSON`);
    console.log('');
    console.log(chalk_1.default.gray('  Example: ') +
        chalk_1.default.white('commitviz heatmap --since 2026-01-01'));
    console.log('');
    process.exit(0);
}
program.parse();
//# sourceMappingURL=index.js.map