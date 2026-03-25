#!/usr/bin/env node
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const scanner_1 = require("./scanner");
const process_1 = require("./process");
const output_1 = require("./output");
async function main() {
    const args = process.argv.slice(2);
    // Parse flags
    const flags = {
        help: args.includes('-h') || args.includes('--help'),
        version: args.includes('-v') || args.includes('--version'),
        dev: args.includes('--dev'),
        all: args.includes('--all'),
        json: args.includes('--json'),
        noHeaders: args.includes('--no-headers'),
        noProcess: args.includes('--no-process'),
        timeout: 1000,
        concurrency: 100,
    };
    // Parse --timeout value
    const timeoutIdx = args.indexOf('--timeout');
    if (timeoutIdx !== -1 && args[timeoutIdx + 1]) {
        flags.timeout = parseInt(args[timeoutIdx + 1], 10);
        if (isNaN(flags.timeout) || flags.timeout < 1) {
            console.error('Error: --timeout must be a positive number');
            process.exit(1);
        }
    }
    // Parse --concurrency value
    const concIdx = args.indexOf('--concurrency');
    if (concIdx !== -1 && args[concIdx + 1]) {
        flags.concurrency = parseInt(args[concIdx + 1], 10);
        if (isNaN(flags.concurrency) || flags.concurrency < 1) {
            console.error('Error: --concurrency must be a positive number');
            process.exit(1);
        }
    }
    if (flags.help) {
        (0, output_1.printHelp)();
        process.exit(0);
    }
    if (flags.version) {
        console.log('dev-portscan v1.0.0');
        process.exit(0);
    }
    // Determine which ports to scan
    let ports;
    // Find positional argument (port range)
    // Build a set of indices that are flag values (not positional args)
    const flagValueIndices = new Set();
    if (timeoutIdx !== -1)
        flagValueIndices.add(timeoutIdx + 1);
    if (concIdx !== -1)
        flagValueIndices.add(concIdx + 1);
    const positionalArgs = args.filter((a, i) => !a.startsWith('-') && !flagValueIndices.has(i));
    if (positionalArgs.length > 0) {
        try {
            ports = (0, scanner_1.parsePortRange)(positionalArgs[0]);
        }
        catch (err) {
            console.error(`Error: ${err.message}`);
            process.exit(1);
        }
    }
    else if (flags.dev) {
        ports = scanner_1.QUICK_DEV_PORTS;
    }
    else {
        ports = scanner_1.TOP_DEV_PORTS;
    }
    // Show banner (unless JSON mode)
    if (!flags.json) {
        (0, output_1.printBanner)();
        console.log('');
        const desc = positionalArgs.length > 0
            ? `Scanning ${ports.length} port${ports.length === 1 ? '' : 's'} (${positionalArgs[0]})`
            : flags.dev
                ? `Quick scanning ${ports.length} common dev ports`
                : `Scanning ${ports.length} common dev ports`;
        console.log(`  ${desc}...`);
        console.log('');
    }
    // Scan ports
    let openCount = 0;
    const results = await (0, scanner_1.scanPorts)(ports, {
        timeout: flags.timeout,
        concurrency: flags.concurrency,
        fetchHeaders: !flags.noHeaders,
        onResult: (result, current, total) => {
            if (result.open)
                openCount++;
            if (!flags.json) {
                (0, output_1.showProgress)(current, total, openCount);
            }
        },
    });
    if (!flags.json) {
        (0, output_1.clearProgress)();
    }
    // Look up processes for open ports
    let processMap = new Map();
    if (!flags.noProcess) {
        const openPorts = results.filter((r) => r.open).map((r) => r.port);
        if (openPorts.length > 0) {
            processMap = (0, process_1.getProcessesForPorts)(openPorts);
        }
    }
    // Output results
    const output = (0, output_1.formatResults)(results, processMap, {
        showClosed: flags.all,
        showHeaders: !flags.noHeaders,
        json: flags.json,
    });
    console.log(output);
}
main().catch((err) => {
    console.error('Fatal error:', err.message);
    process.exit(1);
});
//# sourceMappingURL=index.js.map