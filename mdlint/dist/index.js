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
const config_1 = require("./config");
const linter_1 = require("./linter");
const formatter_1 = require("./formatter");
const watcher_1 = require("./watcher");
const VERSION = "1.0.0";
function parseArgs(args) {
    const result = {
        command: "",
        targets: [],
        flags: {
            json: false,
            ci: false,
            disable: [],
            help: false,
            version: false,
        },
    };
    let i = 0;
    // First non-flag arg is the command
    while (i < args.length) {
        const arg = args[i];
        if (arg === "--json") {
            result.flags.json = true;
        }
        else if (arg === "--ci") {
            result.flags.ci = true;
        }
        else if (arg === "--disable") {
            i++;
            if (i < args.length) {
                result.flags.disable.push(...args[i].split(","));
            }
        }
        else if (arg === "--help" || arg === "-h") {
            result.flags.help = true;
        }
        else if (arg === "--version" || arg === "-v") {
            result.flags.version = true;
        }
        else if (!result.command) {
            result.command = arg;
        }
        else {
            result.targets.push(arg);
        }
        i++;
    }
    return result;
}
function showHelp() {
    console.log(`
\x1b[1mmdlint\x1b[0m - Lint and format markdown files

\x1b[1mUSAGE\x1b[0m
  mdlint <command> [options] <files...>

\x1b[1mCOMMANDS\x1b[0m
  check <path>     Lint markdown files and report issues
  fix <path>       Auto-fix formatting issues in-place
  score <path>     Show quality score (0-100) for each file
  watch <path>     Watch for changes and lint on save

\x1b[1mOPTIONS\x1b[0m
  --json           Output results as JSON
  --ci             Exit with code 1 if any errors found
  --disable <rules> Comma-separated list of rules to disable
  -h, --help       Show this help message
  -v, --version    Show version

\x1b[1mRULES\x1b[0m
  heading-levels          Headings should not skip levels
  list-spacing            Lists need blank lines before/after
  line-length             Lines should not exceed max length (default: 120)
  trailing-whitespace     No trailing whitespace
  blank-lines             File should end with a newline
  consecutive-blank-lines No multiple consecutive blank lines
  heading-blank-lines     Headings need blank lines around them

\x1b[1mCONFIG\x1b[0m
  Create a .mdlintrc.json file to customize rules:

  {
    "rules": {
      "line-length": { "enabled": true, "severity": "warning", "options": { "max": 80 } },
      "trailing-whitespace": { "enabled": false, "severity": "warning" }
    }
  }

\x1b[1mEXAMPLES\x1b[0m
  mdlint check README.md
  mdlint check docs/
  mdlint fix README.md
  mdlint score README.md
  mdlint check --ci --json docs/
  mdlint check --disable line-length,trailing-whitespace docs/
  mdlint watch docs/
`);
}
function main() {
    const args = parseArgs(process.argv.slice(2));
    if (args.flags.version) {
        console.log(`mdlint v${VERSION}`);
        process.exit(0);
    }
    if (args.flags.help || !args.command) {
        showHelp();
        process.exit(0);
    }
    if (args.targets.length === 0) {
        console.error("\x1b[31mError: No target files or directories specified\x1b[0m");
        console.error("Usage: mdlint <command> <path>");
        process.exit(1);
    }
    // Load config from target directory
    const targetDir = path.resolve(args.targets[0].endsWith(".md")
        ? path.dirname(args.targets[0])
        : args.targets[0]);
    let config = (0, config_1.loadConfig)(targetDir);
    // Apply disabled rules
    if (args.flags.disable.length > 0) {
        config = (0, config_1.applyDisabledRules)(config, args.flags.disable);
    }
    switch (args.command) {
        case "check": {
            const allResults = [];
            let hasErrors = false;
            for (const target of args.targets) {
                const resolved = path.resolve(target);
                const files = (0, linter_1.findMarkdownFiles)(resolved);
                if (files.length === 0) {
                    console.error(`\x1b[33mNo markdown files found in: ${target}\x1b[0m`);
                    continue;
                }
                for (const file of files) {
                    const result = (0, linter_1.lintFile)(file, config);
                    allResults.push(result);
                    if (result.issues.some((i) => i.severity === "error")) {
                        hasErrors = true;
                    }
                }
            }
            console.log((0, formatter_1.formatResults)(allResults, args.flags.json));
            if (args.flags.ci && (hasErrors || allResults.some((r) => r.issues.length > 0))) {
                process.exit(1);
            }
            break;
        }
        case "fix": {
            const allResults = [];
            for (const target of args.targets) {
                const resolved = path.resolve(target);
                const files = (0, linter_1.findMarkdownFiles)(resolved);
                if (files.length === 0) {
                    console.error(`\x1b[33mNo markdown files found in: ${target}\x1b[0m`);
                    continue;
                }
                for (const file of files) {
                    const result = (0, linter_1.fixFile)(file, config);
                    allResults.push(result);
                }
            }
            console.log((0, formatter_1.formatResults)(allResults, args.flags.json));
            break;
        }
        case "score": {
            for (const target of args.targets) {
                const resolved = path.resolve(target);
                const files = (0, linter_1.findMarkdownFiles)(resolved);
                if (files.length === 0) {
                    console.error(`\x1b[33mNo markdown files found in: ${target}\x1b[0m`);
                    continue;
                }
                if (args.flags.json) {
                    const scores = files.map((file) => ({
                        file,
                        score: (0, linter_1.scoreFile)(file, config),
                    }));
                    console.log(JSON.stringify(scores, null, 2));
                }
                else {
                    for (const file of files) {
                        const score = (0, linter_1.scoreFile)(file, config);
                        console.log((0, formatter_1.formatScore)(file, score, false));
                    }
                }
            }
            break;
        }
        case "watch": {
            if (args.targets.length > 1) {
                console.error("\x1b[33mWatch mode only supports a single target\x1b[0m");
            }
            (0, watcher_1.watchFiles)(args.targets[0], config, args.flags.json);
            break;
        }
        default:
            console.error(`\x1b[31mUnknown command: ${args.command}\x1b[0m`);
            showHelp();
            process.exit(1);
    }
}
main();
//# sourceMappingURL=index.js.map