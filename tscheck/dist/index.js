#!/usr/bin/env node
"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const path = __importStar(require("path"));
const utils_1 = require("./utils");
const tsconfig_1 = require("./checks/tsconfig");
const unused_1 = require("./checks/unused");
const any_1 = require("./checks/any");
const cycles_1 = require("./checks/cycles");
const coverage_1 = require("./checks/coverage");
const returns_1 = require("./checks/returns");
const reporter_1 = require("./reporter");
function parseArgs(args) {
    const options = {
        cwd: process.cwd(),
        json: false,
        ci: false,
        command: "all",
    };
    const commands = ["unused", "any", "cycles", "coverage", "returns"];
    for (let i = 0; i < args.length; i++) {
        const arg = args[i];
        if (arg === "--json") {
            options.json = true;
        }
        else if (arg === "--ci") {
            options.ci = true;
        }
        else if (arg === "--help" || arg === "-h") {
            printHelp();
            process.exit(0);
        }
        else if (arg === "--version" || arg === "-v") {
            console.log("tscheck-cli v1.0.0");
            process.exit(0);
        }
        else if (arg === "--dir" || arg === "-d") {
            i++;
            if (i < args.length) {
                options.cwd = path.resolve(args[i]);
            }
        }
        else if (commands.includes(arg)) {
            options.command = arg;
        }
    }
    return options;
}
function printHelp() {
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
function generateSuggestions(checks) {
    const suggestions = [];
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
function runChecks(options) {
    const loaded = (0, utils_1.loadProgram)(options.cwd);
    if (!loaded) {
        console.error("Error: Could not find or parse tsconfig.json in " + options.cwd);
        console.error("Make sure you're in a TypeScript project directory.");
        process.exit(1);
        return; // unreachable, but helps TS narrow
    }
    const { program, configPath } = loaded;
    const sourceFiles = (0, utils_1.getProjectSourceFiles)(program);
    if (sourceFiles.length === 0) {
        console.error("Error: No TypeScript source files found.");
        process.exit(1);
    }
    const checks = [];
    if (options.command === "all" || options.command === "unused") {
        if (options.command === "all") {
            checks.push((0, tsconfig_1.checkTsConfig)(configPath, options.cwd));
        }
    }
    // Run requested checks
    switch (options.command) {
        case "all":
            checks.push((0, any_1.checkAnyUsage)(program, options.cwd));
            checks.push((0, unused_1.checkUnusedExports)(program, options.cwd));
            checks.push((0, cycles_1.checkImportCycles)(program, options.cwd));
            checks.push((0, coverage_1.checkTypeCoverage)(program, options.cwd));
            checks.push((0, returns_1.checkMissingReturnTypes)(program, options.cwd));
            break;
        case "unused":
            checks.push((0, unused_1.checkUnusedExports)(program, options.cwd));
            break;
        case "any":
            checks.push((0, any_1.checkAnyUsage)(program, options.cwd));
            break;
        case "cycles":
            checks.push((0, cycles_1.checkImportCycles)(program, options.cwd));
            break;
        case "coverage":
            checks.push((0, coverage_1.checkTypeCoverage)(program, options.cwd));
            break;
        case "returns":
            checks.push((0, returns_1.checkMissingReturnTypes)(program, options.cwd));
            break;
    }
    // Calculate overall score (weighted average)
    const weights = {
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
    const grade = (0, utils_1.scoreToGrade)(overallScore);
    const projectName = path.basename(options.cwd);
    const totalLines = (0, utils_1.countLines)(program, options.cwd);
    const report = {
        project: projectName,
        checks,
        overallScore,
        grade,
        suggestions: generateSuggestions(checks),
        totalFiles: sourceFiles.length,
        totalLines,
    };
    if (options.json) {
        (0, reporter_1.printJson)(report);
    }
    else {
        (0, reporter_1.printReport)(report);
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
//# sourceMappingURL=index.js.map