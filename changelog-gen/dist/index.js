#!/usr/bin/env node
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const fs_1 = require("fs");
const path_1 = require("path");
const parser_1 = require("./parser");
const formatter_1 = require("./formatter");
const VERSION = '1.0.0';
const HELP = `
\x1b[1m\x1b[36mchangelog-gen\x1b[0m — Generate beautiful changelogs from git history

\x1b[1mUSAGE\x1b[0m
  changelog-gen [range] [options]

\x1b[1mEXAMPLES\x1b[0m
  changelog-gen                        # From last tag to HEAD
  changelog-gen v1.0.0..v2.0.0        # Specific version range
  changelog-gen --unreleased           # Changes since last tag
  changelog-gen --format json          # JSON output
  changelog-gen --write                # Write to CHANGELOG.md
  changelog-gen v1.0.0..HEAD -f md -w  # Range + markdown + write

\x1b[1mOPTIONS\x1b[0m
  -f, --format <type>    Output format: markdown|json|plain  [default: plain]
  -w, --write            Write output to CHANGELOG.md
  -o, --output <file>    Output file path                    [default: CHANGELOG.md]
  -u, --unreleased       Show unreleased changes since last tag
  --cwd <dir>            Set working directory               [default: .]
  --no-color             Disable colored output
  --include-body         Include commit body in output
  -v, --version          Show version
  -h, --help             Show this help
`;
function parseArgs(argv) {
    const opts = {
        range: null,
        format: 'plain',
        unreleased: false,
        write: false,
        outputFile: 'CHANGELOG.md',
        cwd: process.cwd(),
        includeBody: false,
        noColor: false,
        showHelp: false,
        showVersion: false,
    };
    const args = argv.slice(2);
    let i = 0;
    while (i < args.length) {
        const arg = args[i];
        switch (arg) {
            case '-h':
            case '--help':
                opts.showHelp = true;
                break;
            case '-v':
            case '--version':
                opts.showVersion = true;
                break;
            case '-f':
            case '--format':
                i++;
                const fmt = args[i];
                if (fmt === 'markdown' || fmt === 'md')
                    opts.format = 'markdown';
                else if (fmt === 'json')
                    opts.format = 'json';
                else if (fmt === 'plain' || fmt === 'text')
                    opts.format = 'plain';
                else {
                    console.error(`Unknown format: ${fmt}. Use markdown, json, or plain.`);
                    process.exit(1);
                }
                break;
            case '-w':
            case '--write':
                opts.write = true;
                break;
            case '-o':
            case '--output':
                i++;
                opts.outputFile = args[i];
                opts.write = true;
                break;
            case '-u':
            case '--unreleased':
                opts.unreleased = true;
                break;
            case '--cwd':
                i++;
                opts.cwd = (0, path_1.resolve)(args[i]);
                break;
            case '--no-color':
                opts.noColor = true;
                break;
            case '--include-body':
                opts.includeBody = true;
                break;
            default:
                // Positional argument — treat as range if it contains '..'
                if (arg.includes('..')) {
                    opts.range = arg;
                }
                else if (!arg.startsWith('-')) {
                    // Could be a single tag/ref — treat as "tag..HEAD"
                    opts.range = `${arg}..HEAD`;
                }
                else {
                    console.error(`Unknown option: ${arg}`);
                    process.exit(1);
                }
                break;
        }
        i++;
    }
    return opts;
}
function main() {
    const opts = parseArgs(process.argv);
    if (opts.showHelp) {
        console.log(HELP);
        process.exit(0);
    }
    if (opts.showVersion) {
        console.log(`changelog-gen v${VERSION}`);
        process.exit(0);
    }
    // Resolve the git range
    const range = (0, parser_1.resolveRange)(opts.range, opts.unreleased, opts.cwd);
    // Parse git log
    const commits = (0, parser_1.parseGitLog)(range, opts.cwd);
    if (commits.length === 0) {
        console.log('\x1b[33mNo commits found for the given range.\x1b[0m');
        if (!range) {
            console.log('\x1b[2mHint: Make sure you\'re in a git repository.\x1b[0m');
        }
        process.exit(0);
    }
    // Group by type
    const groups = (0, parser_1.groupCommits)(commits);
    // Build title
    const latestTag = (0, parser_1.getLatestTag)(opts.cwd);
    const repoName = (0, parser_1.getRepoName)(opts.cwd);
    let title;
    if (opts.range) {
        title = `Changelog: ${opts.range}`;
    }
    else if (opts.unreleased) {
        title = `Unreleased Changes (since ${latestTag || 'beginning'})`;
    }
    else if (latestTag) {
        title = `Changelog: ${latestTag}..HEAD`;
    }
    else {
        title = `Changelog: ${repoName}`;
    }
    const dateStr = new Date().toISOString().split('T')[0];
    // Format output
    const output = (0, formatter_1.format)(groups, opts.format, title, dateStr, opts.noColor);
    // Print to console
    console.log(output);
    // Write to file if requested
    if (opts.write) {
        const outPath = (0, path_1.resolve)(opts.cwd, opts.outputFile);
        let finalContent = output;
        // For markdown, if file exists, prepend new changelog
        if (opts.format === 'markdown' && (0, fs_1.existsSync)(outPath)) {
            const existing = (0, fs_1.readFileSync)(outPath, 'utf-8');
            finalContent = output + '\n\n---\n\n' + existing;
        }
        (0, fs_1.writeFileSync)(outPath, finalContent, 'utf-8');
        console.log(`\n\x1b[32m\u2713 Changelog written to ${outPath}\x1b[0m`);
    }
    // Summary stats
    const totalCommits = groups.reduce((sum, g) => sum + g.commits.length, 0);
    const authors = new Set(groups.flatMap(g => g.commits.map(c => c.author)));
    const breaking = groups.flatMap(g => g.commits.filter(c => c.breaking)).length;
    if (opts.format !== 'json') {
        console.log(`\n\x1b[2mGenerated changelog: ${totalCommits} commits, ${authors.size} authors, ${breaking} breaking changes\x1b[0m`);
    }
}
main();
//# sourceMappingURL=index.js.map