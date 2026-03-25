#!/usr/bin/env node
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const analyzer_1 = require("./analyzer");
const security_1 = require("./security");
const formatter_1 = require("./formatter");
const VERSION = '3.0.0';
// ── Colors ──────────────────────────────────────────────────────────
const C = {
    reset: '\x1b[0m',
    bold: '\x1b[1m',
    dim: '\x1b[2m',
    cyan: '\x1b[36m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    white: '\x1b[37m',
    gray: '\x1b[90m',
};
// ── Help ────────────────────────────────────────────────────────────
function printHelp() {
    console.log(`
${C.bold}${C.cyan}npmdeps${C.reset} ${C.dim}v${VERSION}${C.reset} — Analyze npm package dependencies before installing

${C.bold}USAGE${C.reset}
  ${C.green}npmdeps${C.reset} ${C.yellow}<command>${C.reset} ${C.dim}[package] [options]${C.reset}

${C.bold}COMMANDS${C.reset}
  ${C.yellow}<package>${C.reset}                       Analyze a package (dep tree, sizes, licenses, popularity)
  ${C.yellow}compare${C.reset} ${C.dim}<pkg1> <pkg2> ...${C.reset}    Side-by-side comparison of packages
  ${C.yellow}audit${C.reset} ${C.dim}<package>${C.reset}               Security audit with vulnerability check
  ${C.yellow}size${C.reset} ${C.dim}<package>${C.reset}                Show install size and size breakdown
  ${C.yellow}licenses${C.reset} ${C.dim}<package>${C.reset}            License compatibility check
  ${C.yellow}alternatives${C.reset} ${C.dim}<package>${C.reset}        Find similar/alternative packages
  ${C.yellow}check${C.reset} ${C.dim}<package.json>${C.reset}          Batch analyze all deps in a package.json

${C.bold}OUTPUT FORMATS${C.reset}
  ${C.dim}--format table${C.reset}               Table output (default)
  ${C.dim}--format json${C.reset}                JSON output
  ${C.dim}--format markdown${C.reset}             Markdown output
  ${C.dim}--json${C.reset}                        Shortcut for --format json
  ${C.dim}--md${C.reset}                          Shortcut for --format markdown

${C.bold}OPTIONS${C.reset}
  ${C.dim}--help, -h${C.reset}                    Show this help
  ${C.dim}--version, -v${C.reset}                 Show version

${C.bold}EXAMPLES${C.reset}
  ${C.green}npmdeps express${C.reset}                              ${C.dim}# Full analysis of express${C.reset}
  ${C.green}npmdeps compare express fastify koa${C.reset}          ${C.dim}# Compare frameworks${C.reset}
  ${C.green}npmdeps audit express${C.reset}                        ${C.dim}# Security vulnerability check${C.reset}
  ${C.green}npmdeps size react${C.reset}                           ${C.dim}# Install size breakdown${C.reset}
  ${C.green}npmdeps licenses express${C.reset}                     ${C.dim}# Check license compatibility${C.reset}
  ${C.green}npmdeps alternatives express${C.reset}                 ${C.dim}# Find similar packages${C.reset}
  ${C.green}npmdeps check package.json${C.reset}                   ${C.dim}# Batch check all deps${C.reset}
  ${C.green}npmdeps express --format json${C.reset}                ${C.dim}# JSON output${C.reset}
  ${C.green}npmdeps compare react vue --md${C.reset}               ${C.dim}# Markdown output${C.reset}
`);
}
// ── Parse args ──────────────────────────────────────────────────────
function parseArgs(argv) {
    const positional = [];
    let format = 'table';
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--json') {
            format = 'json';
        }
        else if (arg === '--md' || arg === '--markdown') {
            format = 'markdown';
        }
        else if (arg === '--format' && i + 1 < argv.length) {
            const f = argv[++i];
            if (f === 'json' || f === 'table' || f === 'markdown')
                format = f;
        }
        else if (!arg.startsWith('-')) {
            positional.push(arg);
        }
    }
    const command = positional[0] || '';
    const args = positional.slice(1);
    return { command, args, format };
}
// ── Known commands ──────────────────────────────────────────────────
const COMMANDS = new Set(['compare', 'audit', 'size', 'licenses', 'alternatives', 'check']);
// ── Main ────────────────────────────────────────────────────────────
async function main() {
    const rawArgs = process.argv.slice(2);
    if (rawArgs.includes('--help') || rawArgs.includes('-h') || rawArgs.length === 0) {
        printHelp();
        process.exit(0);
    }
    if (rawArgs.includes('--version') || rawArgs.includes('-v')) {
        console.log(VERSION);
        process.exit(0);
    }
    const { command, args, format } = parseArgs(rawArgs);
    try {
        if (COMMANDS.has(command)) {
            switch (command) {
                case 'compare': {
                    if (args.length < 2) {
                        console.error('Error: compare requires at least 2 packages. Usage: npmdeps compare <pkg1> <pkg2> ...');
                        process.exit(1);
                    }
                    process.stderr.write(`Comparing ${args.join(', ')}...\n`);
                    const result = await (0, analyzer_1.comparePackages)(args);
                    console.log((0, formatter_1.formatCompare)(result, format));
                    break;
                }
                case 'audit': {
                    const pkg = args[0];
                    if (!pkg) {
                        console.error('Error: audit requires a package name. Usage: npmdeps audit <package>');
                        process.exit(1);
                    }
                    process.stderr.write(`Running security audit on ${pkg}...\n`);
                    const report = await (0, security_1.fullSecurityAudit)(pkg);
                    console.log((0, formatter_1.formatSecurityReport)(report, format));
                    break;
                }
                case 'size': {
                    const pkg = args[0];
                    if (!pkg) {
                        console.error('Error: size requires a package name. Usage: npmdeps size <package>');
                        process.exit(1);
                    }
                    const sizeReport = await (0, analyzer_1.analyzeSize)(pkg);
                    console.log((0, formatter_1.formatSize)(sizeReport, format));
                    break;
                }
                case 'licenses': {
                    const pkg = args[0];
                    if (!pkg) {
                        console.error('Error: licenses requires a package name. Usage: npmdeps licenses <package>');
                        process.exit(1);
                    }
                    const licenseReport = await (0, analyzer_1.analyzeLicenses)(pkg);
                    console.log((0, formatter_1.formatLicenses)(licenseReport, format));
                    break;
                }
                case 'alternatives': {
                    const pkg = args[0];
                    if (!pkg) {
                        console.error('Error: alternatives requires a package name. Usage: npmdeps alternatives <package>');
                        process.exit(1);
                    }
                    const alts = await (0, analyzer_1.findAlternatives)(pkg);
                    console.log((0, formatter_1.formatAlternatives)(pkg, alts, format));
                    break;
                }
                case 'check': {
                    const file = args[0] || 'package.json';
                    process.stderr.write(`Checking ${file}...\n`);
                    const batchResults = await (0, analyzer_1.batchCheck)(file);
                    console.log((0, formatter_1.formatBatch)(batchResults, format));
                    break;
                }
            }
        }
        else {
            // Default: treat command as package name
            const pkgName = command;
            if (!pkgName) {
                printHelp();
                process.exit(1);
            }
            process.stderr.write(`Analyzing ${pkgName}...\n`);
            const summary = await (0, analyzer_1.analyzePackage)(pkgName);
            console.log((0, formatter_1.formatPackageInfo)(summary, format));
        }
    }
    catch (err) {
        console.error(`\x1b[31mError:\x1b[0m ${err.message || err}`);
        process.exit(1);
    }
}
main();
//# sourceMappingURL=index.js.map