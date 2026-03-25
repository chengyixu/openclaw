#!/usr/bin/env node
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const recorder_1 = require("./recorder");
const replayer_1 = require("./replayer");
const differ_1 = require("./differ");
const typegen_1 = require("./typegen");
const colors_1 = require("./colors");
const VERSION = '2.0.0';
function usage() {
    console.log(`
  ${colors_1.c.bgCyan(' api-mock ')} v${VERSION}
  ${colors_1.c.dim('Record real API responses and replay them as a mock server.')}

  ${colors_1.c.bold('USAGE')}

    ${colors_1.c.green('api-mock record')} <target-url>  ${colors_1.c.dim('Proxy requests, save responses')}
    ${colors_1.c.green('api-mock replay')} <directory>   ${colors_1.c.dim('Serve saved responses as mock server')}
    ${colors_1.c.green('api-mock diff')}   <old> <new>   ${colors_1.c.dim('Show API changes between recordings')}
    ${colors_1.c.green('api-mock types')}  <directory>   ${colors_1.c.dim('Generate TypeScript types from recordings')}

  ${colors_1.c.bold('RECORD OPTIONS')}

    ${colors_1.c.dim('-p, --port <n>')}     Proxy port (default: 8080)
    ${colors_1.c.dim('-o, --output <dir>')} Output directory (default: ./recordings)

  ${colors_1.c.bold('REPLAY OPTIONS')}

    ${colors_1.c.dim('-p, --port <n>')}      Server port (default: 8080)
    ${colors_1.c.dim('--delay <ms>')}        Add latency to responses (default: 0)
    ${colors_1.c.dim('--fail-rate <0-1>')}   Randomly return 500s (default: 0)
    ${colors_1.c.dim('--no-cors')}           Disable CORS headers

  ${colors_1.c.bold('TYPES OPTIONS')}

    ${colors_1.c.dim('-o, --output <file>')} Output .ts file (default: stdout)

  ${colors_1.c.bold('EXAMPLES')}

    ${colors_1.c.dim('# Record GitHub API calls')}
    api-mock record https://api.github.com -p 3000

    ${colors_1.c.dim('# Replay saved recordings with 200ms delay')}
    api-mock replay ./recordings --delay 200

    ${colors_1.c.dim('# Compare two sets of recordings')}
    api-mock diff ./recordings-v1 ./recordings-v2

    ${colors_1.c.dim('# Generate TypeScript types')}
    api-mock types ./recordings -o src/api-types.ts
`);
}
function parseArgs(args) {
    const command = args[0] || '';
    const positional = [];
    const flags = {};
    let i = 1;
    while (i < args.length) {
        const arg = args[i];
        if (arg.startsWith('--no-')) {
            flags[arg.slice(2)] = 'false';
            i++;
        }
        else if (arg.startsWith('--')) {
            const key = arg.slice(2);
            if (i + 1 < args.length && !args[i + 1].startsWith('-')) {
                flags[key] = args[i + 1];
                i += 2;
            }
            else {
                flags[key] = 'true';
                i++;
            }
        }
        else if (arg.startsWith('-') && arg.length === 2) {
            const key = arg.slice(1);
            if (i + 1 < args.length && !args[i + 1].startsWith('-')) {
                flags[key] = args[i + 1];
                i += 2;
            }
            else {
                flags[key] = 'true';
                i++;
            }
        }
        else {
            positional.push(arg);
            i++;
        }
    }
    return { command, positional, flags };
}
function main() {
    const args = process.argv.slice(2);
    if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
        usage();
        process.exit(0);
    }
    if (args.includes('--version') || args.includes('-v')) {
        console.log(VERSION);
        process.exit(0);
    }
    const { command, positional, flags } = parseArgs(args);
    const port = parseInt(flags['p'] || flags['port'] || '8080', 10);
    switch (command) {
        case 'record': {
            const target = positional[0];
            if (!target) {
                console.error(colors_1.c.red('Error: target URL is required.'));
                console.error(colors_1.c.dim('Usage: api-mock record <target-url>'));
                process.exit(1);
            }
            // Validate URL
            try {
                new URL(target);
            }
            catch {
                console.error(colors_1.c.red(`Error: invalid URL "${target}"`));
                process.exit(1);
            }
            const output = flags['o'] || flags['output'] || './recordings';
            (0, recorder_1.startRecorder)({ target, port, output });
            break;
        }
        case 'replay': {
            const dir = positional[0];
            if (!dir) {
                console.error(colors_1.c.red('Error: recordings directory is required.'));
                console.error(colors_1.c.dim('Usage: api-mock replay <directory>'));
                process.exit(1);
            }
            const delay = parseInt(flags['delay'] || '0', 10);
            const failRate = parseFloat(flags['fail-rate'] || '0');
            const cors = flags['no-cors'] !== 'false';
            if (failRate < 0 || failRate > 1) {
                console.error(colors_1.c.red('Error: --fail-rate must be between 0 and 1'));
                process.exit(1);
            }
            (0, replayer_1.startReplayer)({ dir, port, delay, failRate, cors });
            break;
        }
        case 'diff': {
            const oldDir = positional[0];
            const newDir = positional[1];
            if (!oldDir || !newDir) {
                console.error(colors_1.c.red('Error: two directories are required.'));
                console.error(colors_1.c.dim('Usage: api-mock diff <old-dir> <new-dir>'));
                process.exit(1);
            }
            (0, differ_1.runDiff)(oldDir, newDir);
            break;
        }
        case 'types': {
            const dir = positional[0];
            if (!dir) {
                console.error(colors_1.c.red('Error: recordings directory is required.'));
                console.error(colors_1.c.dim('Usage: api-mock types <directory>'));
                process.exit(1);
            }
            const outFile = flags['o'] || flags['output'] || undefined;
            (0, typegen_1.generateTypes)(dir, outFile);
            break;
        }
        default:
            console.error(colors_1.c.red(`Unknown command: ${command}`));
            usage();
            process.exit(1);
    }
}
main();
//# sourceMappingURL=index.js.map