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
const fs = __importStar(require("fs"));
const parser_1 = require("./parser");
const differ_1 = require("./differ");
const validator_1 = require("./validator");
const secrets_1 = require("./secrets");
// ── Colors ──────────────────────────────────────────────────────────────────
const supportsColor = process.stdout.isTTY && !process.env.NO_COLOR;
const c = {
    reset: supportsColor ? '\x1b[0m' : '',
    bold: supportsColor ? '\x1b[1m' : '',
    dim: supportsColor ? '\x1b[2m' : '',
    red: supportsColor ? '\x1b[31m' : '',
    green: supportsColor ? '\x1b[32m' : '',
    yellow: supportsColor ? '\x1b[33m' : '',
    blue: supportsColor ? '\x1b[34m' : '',
    magenta: supportsColor ? '\x1b[35m' : '',
    cyan: supportsColor ? '\x1b[36m' : '',
    white: supportsColor ? '\x1b[37m' : '',
    bgRed: supportsColor ? '\x1b[41m' : '',
    bgGreen: supportsColor ? '\x1b[42m' : '',
    bgYellow: supportsColor ? '\x1b[43m' : '',
};
// ── CLI Argument Parsing ────────────────────────────────────────────────────
const args = process.argv.slice(2);
const flags = new Set();
const positional = [];
for (const arg of args) {
    if (arg.startsWith('--')) {
        flags.add(arg);
    }
    else if (arg.startsWith('-')) {
        flags.add(arg);
    }
    else {
        positional.push(arg);
    }
}
const jsonOutput = flags.has('--json');
const showHelp = flags.has('--help') || flags.has('-h');
const showVersion = flags.has('--version') || flags.has('-v');
const command = positional[0];
// ── Help ────────────────────────────────────────────────────────────────────
function printHelp() {
    console.log(`
${c.bold}${c.cyan}env-sync${c.reset} — Sync and validate .env files across projects

${c.bold}USAGE${c.reset}
  env-sync <command> [options]

${c.bold}COMMANDS${c.reset}
  ${c.green}diff${c.reset} <file1> <file2>       Compare two .env files
  ${c.green}check${c.reset} [dir]                Validate .env against .env.example
  ${c.green}sync${c.reset} <dir1> <dir2> [...]   Compare shared vars across directories
  ${c.green}example${c.reset} [file]             Generate .env.example from .env
  ${c.green}secrets${c.reset} [file]             Scan for exposed secrets
  ${c.green}list${c.reset} [dir]                 List all .env files in directory

${c.bold}OPTIONS${c.reset}
  --json                    Output as JSON
  --help, -h                Show this help
  --version, -v             Show version

${c.bold}EXAMPLES${c.reset}
  ${c.dim}# Compare .env files${c.reset}
  env-sync diff .env .env.production

  ${c.dim}# Check for missing vars${c.reset}
  env-sync check

  ${c.dim}# Sync vars across services${c.reset}
  env-sync sync ./frontend ./backend ./api

  ${c.dim}# Generate .env.example${c.reset}
  env-sync example .env > .env.example

  ${c.dim}# Scan for secrets${c.reset}
  env-sync secrets .env
`);
}
// ── Formatters ──────────────────────────────────────────────────────────────
function formatDiff(result) {
    console.log(`\n${c.bold}Comparing:${c.reset}`);
    console.log(`  ${c.cyan}Source:${c.reset} ${result.sourceFile}`);
    console.log(`  ${c.cyan}Target:${c.reset} ${result.targetFile}\n`);
    if (result.entries.length === 0) {
        console.log(`  ${c.green}Files are identical!${c.reset}\n`);
        return;
    }
    for (const entry of result.entries) {
        switch (entry.type) {
            case 'missing':
                console.log(`  ${c.red}- ${entry.key}${c.reset}${c.dim} (missing in target)${c.reset}`);
                if (entry.sourceValue) {
                    console.log(`    ${c.dim}source value: ${entry.sourceValue}${c.reset}`);
                }
                break;
            case 'extra':
                console.log(`  ${c.green}+ ${entry.key}${c.reset}${c.dim} (extra in target)${c.reset}`);
                if (entry.targetValue) {
                    console.log(`    ${c.dim}target value: ${entry.targetValue}${c.reset}`);
                }
                break;
            case 'changed':
                console.log(`  ${c.yellow}~ ${entry.key}${c.reset}${c.dim} (value differs)${c.reset}`);
                console.log(`    ${c.red}- ${entry.sourceValue}${c.reset}`);
                console.log(`    ${c.green}+ ${entry.targetValue}${c.reset}`);
                break;
            case 'same':
                // Don't show "same" entries unless verbose
                break;
        }
    }
    console.log(`\n${c.bold}Summary:${c.reset}`);
    if (result.summary.missing > 0) {
        console.log(`  ${c.red}Missing: ${result.summary.missing}${c.reset}`);
    }
    if (result.summary.extra > 0) {
        console.log(`  ${c.green}Extra:   ${result.summary.extra}${c.reset}`);
    }
    if (result.summary.changed > 0) {
        console.log(`  ${c.yellow}Changed: ${result.summary.changed}${c.reset}`);
    }
    console.log(`  ${c.dim}Same:    ${result.summary.same}${c.reset}`);
    console.log(`  Total:   ${result.summary.total}\n`);
}
function formatValidation(result) {
    console.log(`\n${c.bold}Validating:${c.reset} ${result.file}\n`);
    if (result.errors.length === 0 && result.warnings.length === 0 && result.secrets.length === 0) {
        console.log(`  ${c.green}All checks passed!${c.reset}\n`);
        return;
    }
    if (result.errors.length > 0) {
        console.log(`  ${c.bold}${c.red}Errors:${c.reset}`);
        for (const err of result.errors) {
            const lineInfo = err.line ? ` ${c.dim}(line ${err.line})${c.reset}` : '';
            console.log(`    ${c.red}x ${err.message}${c.reset}${lineInfo}`);
        }
        console.log();
    }
    if (result.warnings.length > 0) {
        console.log(`  ${c.bold}${c.yellow}Warnings:${c.reset}`);
        for (const warn of result.warnings) {
            const lineInfo = warn.line ? ` ${c.dim}(line ${warn.line})${c.reset}` : '';
            console.log(`    ${c.yellow}! ${warn.message}${c.reset}${lineInfo}`);
        }
        console.log();
    }
    if (result.secrets.length > 0) {
        formatSecrets(result.secrets);
    }
}
function formatSecrets(secrets) {
    if (secrets.length === 0)
        return;
    console.log(`  ${c.bold}${c.magenta}Secrets Detected:${c.reset}`);
    for (const s of secrets) {
        const sevColor = s.severity === 'high' ? c.red : s.severity === 'medium' ? c.yellow : c.dim;
        console.log(`    ${sevColor}[${s.severity.toUpperCase()}]${c.reset} ${c.bold}${s.key}${c.reset} — ${s.reason}`);
        console.log(`           ${c.dim}value: ${s.value}${c.reset}`);
    }
    console.log();
}
function formatSync(result) {
    console.log(`\n${c.bold}Syncing directories:${c.reset}`);
    for (const dir of result.directories) {
        console.log(`  ${c.cyan}${dir}${c.reset}`);
    }
    console.log();
    console.log(`  ${c.dim}Shared variables: ${result.sharedKeys.length}${c.reset}`);
    if (result.conflicts.length === 0) {
        console.log(`  ${c.green}No conflicts! All shared variables have consistent values.${c.reset}\n`);
        return;
    }
    console.log(`  ${c.yellow}Conflicts: ${result.conflicts.length}${c.reset}\n`);
    for (const conflict of result.conflicts) {
        console.log(`  ${c.bold}${c.yellow}${conflict.key}${c.reset}`);
        for (const val of conflict.values) {
            console.log(`    ${c.dim}${val.directory}${c.reset} = ${c.white}${val.value}${c.reset}`);
        }
        console.log();
    }
}
// ── Commands ────────────────────────────────────────────────────────────────
function cmdDiff() {
    const file1 = positional[1];
    const file2 = positional[2];
    if (!file1 || !file2) {
        console.error(`${c.red}Error: diff requires two file paths${c.reset}`);
        console.error(`Usage: env-sync diff <file1> <file2>`);
        process.exit(1);
    }
    try {
        const source = (0, parser_1.parseEnvFile)(file1);
        const target = (0, parser_1.parseEnvFile)(file2);
        const result = (0, differ_1.diffEnvFiles)(source, target);
        if (jsonOutput) {
            console.log(JSON.stringify(result, null, 2));
        }
        else {
            formatDiff(result);
        }
        // Exit code 1 if there are differences
        if (result.summary.missing > 0 || result.summary.extra > 0 || result.summary.changed > 0) {
            process.exit(1);
        }
    }
    catch (err) {
        console.error(`${c.red}Error: ${err.message}${c.reset}`);
        process.exit(1);
    }
}
function cmdCheck() {
    const dir = positional[1] || '.';
    const resolvedDir = path.resolve(dir);
    // Find .env and .env.example
    const envPath = path.join(resolvedDir, '.env');
    const examplePath = path.join(resolvedDir, '.env.example');
    if (!fs.existsSync(envPath)) {
        console.error(`${c.red}Error: .env not found in ${resolvedDir}${c.reset}`);
        process.exit(1);
    }
    try {
        const envFile = (0, parser_1.parseEnvFile)(envPath);
        let result;
        if (fs.existsSync(examplePath)) {
            const exampleFile = (0, parser_1.parseEnvFile)(examplePath);
            result = (0, validator_1.validateAgainstExample)(envFile, exampleFile);
        }
        else {
            console.log(`${c.yellow}No .env.example found, running standalone validation...${c.reset}`);
            result = (0, validator_1.validateStandalone)(envFile);
        }
        if (jsonOutput) {
            console.log(JSON.stringify(result, null, 2));
        }
        else {
            formatValidation(result);
        }
        if (!result.isValid) {
            process.exit(1);
        }
    }
    catch (err) {
        console.error(`${c.red}Error: ${err.message}${c.reset}`);
        process.exit(1);
    }
}
function cmdSync() {
    const dirs = positional.slice(1);
    if (dirs.length < 2) {
        console.error(`${c.red}Error: sync requires at least two directories${c.reset}`);
        console.error(`Usage: env-sync sync <dir1> <dir2> [...]`);
        process.exit(1);
    }
    try {
        const envFiles = [];
        for (const dir of dirs) {
            const resolvedDir = path.resolve(dir);
            const envPath = path.join(resolvedDir, '.env');
            if (!fs.existsSync(envPath)) {
                // Try to find any .env* file
                const found = (0, parser_1.findEnvFiles)(resolvedDir);
                if (found.length === 0) {
                    console.error(`${c.yellow}Warning: No .env files in ${resolvedDir}${c.reset}`);
                    continue;
                }
                // Use the first .env file found
                envFiles.push({ dir: resolvedDir, file: (0, parser_1.parseEnvFile)(found[0]) });
            }
            else {
                envFiles.push({ dir: resolvedDir, file: (0, parser_1.parseEnvFile)(envPath) });
            }
        }
        if (envFiles.length < 2) {
            console.error(`${c.red}Error: Need at least 2 directories with .env files${c.reset}`);
            process.exit(1);
        }
        const result = (0, differ_1.syncCompare)(envFiles);
        if (jsonOutput) {
            console.log(JSON.stringify(result, null, 2));
        }
        else {
            formatSync(result);
        }
        if (result.conflicts.length > 0) {
            process.exit(1);
        }
    }
    catch (err) {
        console.error(`${c.red}Error: ${err.message}${c.reset}`);
        process.exit(1);
    }
}
function cmdExample() {
    const file = positional[1] || '.env';
    try {
        const envFile = (0, parser_1.parseEnvFile)(file);
        const example = (0, parser_1.generateExample)(envFile);
        process.stdout.write(example);
    }
    catch (err) {
        console.error(`${c.red}Error: ${err.message}${c.reset}`);
        process.exit(1);
    }
}
function cmdSecrets() {
    const file = positional[1] || '.env';
    try {
        const envFile = (0, parser_1.parseEnvFile)(file);
        const secrets = [];
        for (const entry of envFile.entries) {
            const warning = (0, secrets_1.detectSecret)(entry.key, entry.value);
            if (warning) {
                secrets.push(warning);
            }
        }
        if (jsonOutput) {
            console.log(JSON.stringify({ file: envFile.filePath, secrets }, null, 2));
        }
        else {
            console.log(`\n${c.bold}Scanning:${c.reset} ${envFile.filePath}\n`);
            if (secrets.length === 0) {
                console.log(`  ${c.green}No secrets detected.${c.reset}\n`);
            }
            else {
                formatSecrets(secrets);
                console.log(`  ${c.bold}Total: ${secrets.length} potential secret(s) found.${c.reset}\n`);
                process.exit(1);
            }
        }
    }
    catch (err) {
        console.error(`${c.red}Error: ${err.message}${c.reset}`);
        process.exit(1);
    }
}
function cmdList() {
    const dir = positional[1] || '.';
    try {
        const files = (0, parser_1.findEnvFiles)(dir);
        if (jsonOutput) {
            console.log(JSON.stringify({ directory: path.resolve(dir), files }, null, 2));
        }
        else {
            console.log(`\n${c.bold}Env files in ${path.resolve(dir)}:${c.reset}\n`);
            if (files.length === 0) {
                console.log(`  ${c.dim}No .env files found.${c.reset}\n`);
            }
            else {
                for (const f of files) {
                    const basename = path.basename(f);
                    const envFile = (0, parser_1.parseEnvFile)(f);
                    console.log(`  ${c.cyan}${basename}${c.reset} ${c.dim}(${envFile.entries.length} variables)${c.reset}`);
                }
                console.log();
            }
        }
    }
    catch (err) {
        console.error(`${c.red}Error: ${err.message}${c.reset}`);
        process.exit(1);
    }
}
// ── Main ────────────────────────────────────────────────────────────────────
function main() {
    if (showVersion) {
        const pkg = require('../package.json');
        console.log(`env-sync v${pkg.version}`);
        return;
    }
    if (showHelp || !command) {
        printHelp();
        return;
    }
    switch (command) {
        case 'diff':
            cmdDiff();
            break;
        case 'check':
            cmdCheck();
            break;
        case 'sync':
            cmdSync();
            break;
        case 'example':
            cmdExample();
            break;
        case 'secrets':
            cmdSecrets();
            break;
        case 'list':
            cmdList();
            break;
        default:
            console.error(`${c.red}Unknown command: ${command}${c.reset}`);
            printHelp();
            process.exit(1);
    }
}
main();
//# sourceMappingURL=index.js.map