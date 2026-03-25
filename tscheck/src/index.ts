#!/usr/bin/env node

import * as path from "path";
import { loadProgram, scoreToGrade, countLines, getProjectSourceFiles } from "./utils";
import { checkTsConfig } from "./checks/tsconfig";
import { checkUnusedExports } from "./checks/unused";
import { checkAnyUsage } from "./checks/any";
import { checkImportCycles } from "./checks/cycles";
import { checkTypeCoverage } from "./checks/coverage";
import { checkMissingReturnTypes } from "./checks/returns";
import { printReport, printJson } from "./reporter";
import { HealthReport, CheckResult, Command, TsCheckOptions } from "./types";

function parseArgs(args: string[]): TsCheckOptions {
  const options: TsCheckOptions = {
    cwd: process.cwd(),
    json: false,
    ci: false,
    command: "all",
  };

  const commands: Command[] = ["unused", "any", "cycles", "coverage", "returns"];

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];

    if (arg === "--json") {
      options.json = true;
    } else if (arg === "--ci") {
      options.ci = true;
    } else if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    } else if (arg === "--version" || arg === "-v") {
      console.log("tscheck-cli v1.0.0");
      process.exit(0);
    } else if (arg === "--dir" || arg === "-d") {
      i++;
      if (i < args.length) {
        options.cwd = path.resolve(args[i]);
      }
    } else if (commands.includes(arg as Command)) {
      options.command = arg as Command;
    }
  }

  return options;
}

function printHelp(): void {
  console.log(`
tscheck — Quick TypeScript Project Health Checker

USAGE
  tscheck                    Run all checks on current project
  tscheck unused             Find unused exports
  tscheck any                Count and list 'any' usage
  tscheck cycles             Check for import cycles
  tscheck coverage           Measure type coverage percentage
  tscheck returns            Find missing return types

OPTIONS
  --json                     Output results as JSON
  --ci                       CI mode: exit code 1 if grade < C
  --dir, -d <path>           Specify project directory
  --help, -h                 Show this help message
  --version, -v              Show version

EXAMPLES
  tscheck                    Full health report
  tscheck any --json         JSON output of any usage
  tscheck --ci               CI pipeline check
  tscheck -d ./my-project    Check a specific directory
`);
}

function generateSuggestions(checks: CheckResult[]): string[] {
  const suggestions: string[] = [];

  for (const check of checks) {
    if (check.name === "tsconfig" && check.score < 80) {
      suggestions.push('Enable "strict": true in tsconfig.json — it catches the most bugs per line of config');
    }
    if (check.name === "any-usage" && check.score < 70) {
      suggestions.push("Reduce 'any' usage: replace with 'unknown', generics, or proper interfaces");
    }
    if (check.name === "import-cycles" && check.score < 100) {
      suggestions.push("Break import cycles by extracting shared types into a separate module");
    }
    if (check.name === "type-coverage" && check.score < 80) {
      suggestions.push("Improve type coverage by adding explicit type annotations to function parameters");
    }
    if (check.name === "return-types" && check.score < 70) {
      suggestions.push("Add explicit return types to exported functions — it improves API documentation and catches bugs");
    }
    if (check.name === "unused-exports" && check.score < 80) {
      suggestions.push("Remove unused exports to reduce bundle size and API surface area");
    }
  }

  if (suggestions.length === 0) {
    suggestions.push("Your TypeScript project is in great shape! Keep up the good work.");
  }

  return suggestions;
}

function runChecks(options: TsCheckOptions): void {
  const loaded = loadProgram(options.cwd);

  if (!loaded) {
    console.error("Error: Could not find or parse tsconfig.json in " + options.cwd);
    console.error("Make sure you're in a TypeScript project directory.");
    process.exit(1);
    return; // unreachable, but helps TS narrow
  }

  const { program, configPath } = loaded;
  const sourceFiles = getProjectSourceFiles(program);

  if (sourceFiles.length === 0) {
    console.error("Error: No TypeScript source files found.");
    process.exit(1);
  }

  const checks: CheckResult[] = [];

  if (options.command === "all" || options.command === "unused") {
    if (options.command === "all") {
      checks.push(checkTsConfig(configPath, options.cwd));
    }
  }

  // Run requested checks
  switch (options.command) {
    case "all":
      checks.push(checkAnyUsage(program, options.cwd));
      checks.push(checkUnusedExports(program, options.cwd));
      checks.push(checkImportCycles(program, options.cwd));
      checks.push(checkTypeCoverage(program, options.cwd));
      checks.push(checkMissingReturnTypes(program, options.cwd));
      break;
    case "unused":
      checks.push(checkUnusedExports(program, options.cwd));
      break;
    case "any":
      checks.push(checkAnyUsage(program, options.cwd));
      break;
    case "cycles":
      checks.push(checkImportCycles(program, options.cwd));
      break;
    case "coverage":
      checks.push(checkTypeCoverage(program, options.cwd));
      break;
    case "returns":
      checks.push(checkMissingReturnTypes(program, options.cwd));
      break;
  }

  // Calculate overall score (weighted average)
  const weights: Record<string, number> = {
    "tsconfig": 20,
    "any-usage": 20,
    "unused-exports": 10,
    "import-cycles": 20,
    "type-coverage": 20,
    "return-types": 10,
  };

  let totalWeight = 0;
  let weightedScore = 0;

  for (const check of checks) {
    const w = weights[check.name] || 10;
    totalWeight += w;
    weightedScore += check.score * w;
  }

  const overallScore = totalWeight > 0 ? Math.round(weightedScore / totalWeight) : 0;
  const grade = scoreToGrade(overallScore);

  const projectName = path.basename(options.cwd);
  const totalLines = countLines(program, options.cwd);

  const report: HealthReport = {
    project: projectName,
    checks,
    overallScore,
    grade,
    suggestions: generateSuggestions(checks),
    totalFiles: sourceFiles.length,
    totalLines,
  };

  if (options.json) {
    printJson(report);
  } else {
    printReport(report);
  }

  // CI mode: exit 1 if grade < C
  if (options.ci) {
    const passingGrades = ["A", "B", "C"];
    if (!passingGrades.includes(grade)) {
      process.exit(1);
    }
  }
}

// Main
const args = process.argv.slice(2);
const options = parseArgs(args);
runChecks(options);
