#!/usr/bin/env node
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const commander_1 = require("commander");
const overview_1 = require("./commands/overview");
const complexity_1 = require("./commands/complexity");
const duplicates_1 = require("./commands/duplicates");
const size_1 = require("./commands/size");
const history_1 = require("./commands/history");
const compare_1 = require("./commands/compare");
const badge_1 = require("./commands/badge");
const program = new commander_1.Command();
function parseExcludes(val) {
    if (!val)
        return [];
    return val.split(",").map(s => s.trim()).filter(Boolean);
}
program
    .name("codestats")
    .description("Analyze codebase statistics from the terminal")
    .version("1.0.0")
    .option("--lang <language>", "Filter by language (e.g., typescript, python)")
    .option("--exclude <patterns>", "Comma-separated list of directories to exclude")
    .option("--json", "Output results as JSON")
    .argument("[dir]", "Directory to analyze", ".")
    .action((dir, opts) => {
    const excludes = parseExcludes(opts.exclude);
    const result = (0, overview_1.computeOverview)(dir, excludes, opts.lang);
    if (opts.json) {
        console.log(JSON.stringify(result, null, 2));
    }
    else {
        (0, overview_1.printOverview)(result);
    }
});
program
    .command("complexity [dir]")
    .description("Analyze cyclomatic complexity per file")
    .option("--exclude <patterns>", "Comma-separated list of directories to exclude")
    .option("--json", "Output results as JSON")
    .option("--limit <n>", "Number of files to show", "20")
    .action((dir = ".", opts) => {
    const excludes = parseExcludes(opts.exclude);
    const results = (0, complexity_1.analyzeComplexity)(dir, excludes);
    if (opts.json) {
        console.log(JSON.stringify(results, null, 2));
    }
    else {
        (0, complexity_1.printComplexity)(results, parseInt(opts.limit));
    }
});
program
    .command("duplicates [dir]")
    .description("Find duplicate code blocks")
    .option("--exclude <patterns>", "Comma-separated list of directories to exclude")
    .option("--json", "Output results as JSON")
    .option("--min-lines <n>", "Minimum block size for duplicate detection", "6")
    .option("--limit <n>", "Number of groups to show", "15")
    .action((dir = ".", opts) => {
    const excludes = parseExcludes(opts.exclude);
    const results = (0, duplicates_1.findDuplicates)(dir, excludes, parseInt(opts.minLines));
    if (opts.json) {
        console.log(JSON.stringify(results, null, 2));
    }
    else {
        (0, duplicates_1.printDuplicates)(results, parseInt(opts.limit));
    }
});
program
    .command("size [dir]")
    .description("Rank files by size")
    .option("--exclude <patterns>", "Comma-separated list of directories to exclude")
    .option("--json", "Output results as JSON")
    .option("--limit <n>", "Number of files to show", "25")
    .action((dir = ".", opts) => {
    const excludes = parseExcludes(opts.exclude);
    const results = (0, size_1.analyzeSizes)(dir, excludes);
    if (opts.json) {
        console.log(JSON.stringify(results, null, 2));
    }
    else {
        (0, size_1.printSizes)(results, parseInt(opts.limit));
    }
});
program
    .command("history [dir]")
    .description("Show lines of code changes over time (from git)")
    .option("--json", "Output results as JSON")
    .option("--limit <n>", "Number of commits to analyze", "30")
    .action((dir = ".", opts) => {
    const results = (0, history_1.getHistory)(dir, parseInt(opts.limit));
    if (opts.json) {
        console.log(JSON.stringify(results, null, 2));
    }
    else {
        (0, history_1.printHistory)(results);
    }
});
program
    .command("compare <range>")
    .description("Compare branches (e.g., main..feature)")
    .option("--json", "Output results as JSON")
    .argument("[dir]", "Directory to analyze", ".")
    .action((range, dir, opts) => {
    const result = (0, compare_1.compareBranches)(dir, range);
    if (opts.json) {
        console.log(JSON.stringify(result, null, 2));
    }
    else {
        (0, compare_1.printCompare)(result);
    }
});
program
    .command("badge [dir]")
    .description("Generate shields.io badge URLs")
    .option("--exclude <patterns>", "Comma-separated list of directories to exclude")
    .option("--json", "Output results as JSON")
    .action((dir = ".", opts) => {
    const excludes = parseExcludes(opts.exclude);
    const badges = (0, badge_1.generateBadges)(dir, excludes);
    if (opts.json) {
        console.log(JSON.stringify(badges, null, 2));
    }
    else {
        (0, badge_1.printBadges)(badges);
    }
});
program.parse();
//# sourceMappingURL=index.js.map