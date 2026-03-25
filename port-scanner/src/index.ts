#!/usr/bin/env node

import { scanPorts, parsePortRange, TOP_DEV_PORTS, QUICK_DEV_PORTS } from './scanner';
import { getProcessesForPorts } from './process';
import {
  formatResults,
  showProgress,
  clearProgress,
  printBanner,
  printHelp,
} from './output';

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
    printHelp();
    process.exit(0);
  }

  if (flags.version) {
    console.log('dev-portscan v1.0.0');
    process.exit(0);
  }

  // Determine which ports to scan
  let ports: number[];

  // Find positional argument (port range)
  // Build a set of indices that are flag values (not positional args)
  const flagValueIndices = new Set<number>();
  if (timeoutIdx !== -1) flagValueIndices.add(timeoutIdx + 1);
  if (concIdx !== -1) flagValueIndices.add(concIdx + 1);

  const positionalArgs = args.filter(
    (a, i) => !a.startsWith('-') && !flagValueIndices.has(i)
  );

  if (positionalArgs.length > 0) {
    try {
      ports = parsePortRange(positionalArgs[0]);
    } catch (err: any) {
      console.error(`Error: ${err.message}`);
      process.exit(1);
    }
  } else if (flags.dev) {
    ports = QUICK_DEV_PORTS;
  } else {
    ports = TOP_DEV_PORTS;
  }

  // Show banner (unless JSON mode)
  if (!flags.json) {
    printBanner();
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
  const results = await scanPorts(ports, {
    timeout: flags.timeout,
    concurrency: flags.concurrency,
    fetchHeaders: !flags.noHeaders,
    onResult: (result, current, total) => {
      if (result.open) openCount++;
      if (!flags.json) {
        showProgress(current, total, openCount);
      }
    },
  });

  if (!flags.json) {
    clearProgress();
  }

  // Look up processes for open ports
  let processMap = new Map();
  if (!flags.noProcess) {
    const openPorts = results.filter((r) => r.open).map((r) => r.port);
    if (openPorts.length > 0) {
      processMap = getProcessesForPorts(openPorts);
    }
  }

  // Output results
  const output = formatResults(results, processMap, {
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
