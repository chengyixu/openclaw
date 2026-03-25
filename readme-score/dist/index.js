#!/usr/bin/env node
"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const commander_1 = require("commander");
const chalk_1 = __importDefault(require("chalk"));
const scorer_1 = require("./scorer");
const display_1 = require("./display");
const fetcher_1 = require("./fetcher");
const program = new commander_1.Command();
program
    .name('readme-score')
    .description('Score any README.md for completeness and quality')
    .version('1.0.0')
    .argument('[target]', 'Path to README, directory, or GitHub owner/repo', '.')
    .option('-j, --json', 'Output results as JSON')
    .option('-q, --quiet', 'Only output the score number')
    .option('--no-suggestions', 'Hide improvement suggestions')
    .action(async (target, options) => {
    try {
        // Fetch README content
        if (!options.quiet) {
            console.log(chalk_1.default.gray(`\nFetching README from: ${target}...`));
        }
        const { content, source } = await (0, fetcher_1.fetchReadme)(target);
        if (!content || content.trim().length === 0) {
            console.error(chalk_1.default.red('Error: README file is empty.'));
            process.exit(1);
        }
        // Score it
        const report = (0, scorer_1.scoreReadme)(content);
        // Output
        if (options.json) {
            console.log(JSON.stringify(report, null, 2));
        }
        else if (options.quiet) {
            const pct = Math.round((report.totalScore / report.maxTotal) * 100);
            console.log(pct);
        }
        else {
            (0, display_1.displayReport)(report, source);
        }
        // Exit with non-zero if score is below 50%
        const pct = Math.round((report.totalScore / report.maxTotal) * 100);
        if (pct < 50) {
            process.exit(1);
        }
    }
    catch (error) {
        console.error(chalk_1.default.red(`\nError: ${error.message}`));
        process.exit(1);
    }
});
program.parse();
//# sourceMappingURL=index.js.map