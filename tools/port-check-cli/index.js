#!/usr/bin/env node
'use strict';

const net = require('net');

const VERSION = '1.0.0';

function showHelp() {
  console.log(`
port-check-cli v${VERSION}
Check if one or more ports are open on a host.

USAGE:
  port-check-cli <port> [port2 ...] [options]
  port-check-cli <host> <port> [port2 ...] [options]

EXAMPLES:
  port-check-cli 3000
  port-check-cli example.com 443
  port-check-cli localhost 3000 8080 9000
  port-check-cli 80 443 --host example.com --timeout 5000

OPTIONS:
  --host <host>       Target host (default: localhost)
  --timeout <ms>      Connection timeout in ms (default: 3000)
  --json              Output results as JSON
  -h, --help          Show this help
  -v, --version       Show version
`);
}

function checkPort(host, port, timeout) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let status = 'closed';

    socket.setTimeout(timeout);

    socket.on('connect', () => {
      status = 'open';
      socket.destroy();
    });

    socket.on('timeout', () => {
      status = 'timeout';
      socket.destroy();
    });

    socket.on('error', (err) => {
      if (err.code === 'ECONNREFUSED') status = 'closed';
      else if (err.code === 'EHOSTUNREACH' || err.code === 'ENETUNREACH') status = 'unreachable';
      else status = 'error';
      socket.destroy();
    });

    socket.on('close', () => {
      resolve({ host, port, status });
    });

    socket.connect(port, host);
  });
}

function statusIcon(status) {
  switch (status) {
    case 'open': return '\x1b[32m✓ OPEN\x1b[0m';
    case 'closed': return '\x1b[31m✗ CLOSED\x1b[0m';
    case 'timeout': return '\x1b[33m⏱ TIMEOUT\x1b[0m';
    default: return '\x1b[31m✗ ' + status.toUpperCase() + '\x1b[0m';
  }
}

async function main() {
  const args = process.argv.slice(2);

  if (args.length === 0 || args.includes('-h') || args.includes('--help')) {
    showHelp();
    process.exit(0);
  }

  if (args.includes('-v') || args.includes('--version')) {
    console.log(VERSION);
    process.exit(0);
  }

  let host = 'localhost';
  let timeout = 3000;
  let jsonOutput = false;
  const ports = [];

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--host') { host = args[++i]; continue; }
    if (a === '--timeout') { timeout = parseInt(args[++i], 10); continue; }
    if (a === '--json') { jsonOutput = true; continue; }
    // If it looks like a hostname (contains letters and not all digits), treat as host
    if (isNaN(parseInt(a, 10)) && !a.startsWith('--')) {
      host = a;
    } else if (!isNaN(parseInt(a, 10))) {
      ports.push(parseInt(a, 10));
    }
  }

  if (ports.length === 0) {
    console.error('Error: at least one port number is required.');
    showHelp();
    process.exit(1);
  }

  // Validate ports
  for (const p of ports) {
    if (p < 1 || p > 65535) {
      console.error(`Error: invalid port ${p} (must be 1-65535)`);
      process.exit(1);
    }
  }

  if (!jsonOutput) {
    console.log(`\nChecking ${ports.length} port(s) on \x1b[36m${host}\x1b[0m (timeout: ${timeout}ms)\n`);
  }

  const results = await Promise.all(ports.map(p => checkPort(host, p, timeout)));

  if (jsonOutput) {
    console.log(JSON.stringify(results, null, 2));
  } else {
    for (const r of results) {
      const padded = String(r.port).padStart(5);
      console.log(`  Port ${padded}  ${statusIcon(r.status)}`);
    }
    console.log();
    const openCount = results.filter(r => r.status === 'open').length;
    console.log(`  ${openCount}/${results.length} port(s) open`);
    console.log();
  }

  const allClosed = results.every(r => r.status !== 'open');
  process.exit(allClosed && ports.length === 1 ? 1 : 0);
}

main().catch(err => {
  console.error('Fatal error:', err.message);
  process.exit(1);
});
