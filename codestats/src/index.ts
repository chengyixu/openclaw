#!/usr/bin/env node

import { Command } from "commander";
import { computeOverview, printOverview } from "./commands/overview";
import { analyzeComplexity, printComplexity } from "./commands/complexity";
import { findDuplicates, printDuplicates } from "./commands/duplicates";
import { analyzeSizes, printSizes } from "./commands/size";
import { getHistory, printHistory } from "./commands/history";
import { compareBranches, printCompare } from "./commands/compare";
import { generateBadges, printBadges } from "./commands/badge";

const program = new Command();

function parseExcludes(val: string | undefined): string[] {
  if (!val) return [];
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
  .action((dir: string, opts) => {
    const excludes = parseExcludes(opts.exclude);
    const result = computeOverview(dir, excludes, opts.lang);

    if (opts.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      printOverview(result);
    }
  });

program
  .command("complexity [dir]")
  .description("Analyze cyclomatic complexity per file")
  .option("--exclude <patterns>", "Comma-separated list of directories to exclude")
  .option("--json", "Output results as JSON")
  .option("--limit <n>", "Number of files to show", "20")
  .action((dir: string = ".", opts) => {
    const excludes = parseExcludes(opts.exclude);
    const results = analyzeComplexity(dir, excludes);

    if (opts.json) {
      console.log(JSON.stringify(results, null, 2));
    } else {
      printComplexity(results, parseInt(opts.limit));
    }
  });

program
  .command("duplicates [dir]")
  .description("Find duplicate code blocks")
  .option("--exclude <patterns>", "Comma-separated list of directories to exclude")
  .option("--json", "Output results as JSON")
  .option("--min-lines <n>", "Minimum block size for duplicate detection", "6")
  .option("--limit <n>", "Number of groups to show", "15")
  .action((dir: string = ".", opts) => {
    const excludes = parseExcludes(opts.exclude);
    const results = findDuplicates(dir, excludes, parseInt(opts.minLines));

    if (opts.json) {
      console.log(JSON.stringify(results, null, 2));
    } else {
      printDuplicates(results, parseInt(opts.limit));
    }
  });

program
  .command("size [dir]")
  .description("Rank files by size")
  .option("--exclude <patterns>", "Comma-separated list of directories to exclude")
  .option("--json", "Output results as JSON")
  .option("--limit <n>", "Number of files to show", "25")
  .action((dir: string = ".", opts) => {
    const excludes = parseExcludes(opts.exclude);
    const results = analyzeSizes(dir, excludes);

    if (opts.json) {
      console.log(JSON.stringify(results, null, 2));
    } else {
      printSizes(results, parseInt(opts.limit));
    }
  });

program
  .command("history [dir]")
  .description("Show lines of code changes over time (from git)")
  .option("--json", "Output results as JSON")
  .option("--limit <n>", "Number of commits to analyze", "30")
  .action((dir: string = ".", opts) => {
    const results = getHistory(dir, parseInt(opts.limit));

    if (opts.json) {
      console.log(JSON.stringify(results, null, 2));
    } else {
      printHistory(results);
    }
  });

program
  .command("compare <range>")
  .description("Compare branches (e.g., main..feature)")
  .option("--json", "Output results as JSON")
  .argument("[dir]", "Directory to analyze", ".")
  .action((range: string, dir: string, opts) => {
    const result = compareBranches(dir, range);

    if (opts.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      printCompare(result);
    }
  });

program
  .command("badge [dir]")
  .description("Generate shields.io badge URLs")
  .option("--exclude <patterns>", "Comma-separated list of directories to exclude")
  .option("--json", "Output results as JSON")
  .action((dir: string = ".", opts) => {
    const excludes = parseExcludes(opts.exclude);
    const badges = generateBadges(dir, excludes);

    if (opts.json) {
      console.log(JSON.stringify(badges, null, 2));
    } else {
      printBadges(badges);
    }
  });

program.parse();
