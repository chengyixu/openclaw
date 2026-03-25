#!/usr/bin/env node

import { program } from 'commander';
import chalk from 'chalk';
import Table from 'cli-table3';
import {
  getListeningPorts,
  getProcessInfo,
  killProcess,
  checkPort,
  findAvailablePort,
  scanRange,
} from '../lib/scanner.js';

program
  .name('portscan')
  .description('Find what\'s running on which ports')
  .version('1.0.0');

program
  .command('list')
  .alias('ls')
  .description('List all listening ports')
  .option('--json', 'Output as JSON')
  .option('-p, --port <port>', 'Filter by port number', parseInt)
  .action((options) => {
    let ports = getListeningPorts();

    if (options.port) {
      ports = ports.filter(p => p.port === options.port);
    }

    if (options.json) {
      console.log(JSON.stringify(ports, null, 2));
      return;
    }

    if (ports.length === 0) {
      console.log(chalk.yellow('  No listening ports found'));
      return;
    }

    const table = new Table({
      head: ['Port', 'PID', 'Command', 'User', 'Host'],
      style: { head: ['cyan'] },
    });

    for (const p of ports) {
      table.push([
        chalk.green(p.port),
        p.pid,
        p.command.slice(0, 30),
        p.user,
        p.host,
      ]);
    }

    console.log(table.toString());
    console.log(chalk.gray(`  ${ports.length} listening ports`));
  });

program
  .command('check <port>')
  .description('Check if a specific port is in use')
  .option('-h, --host <host>', 'Host to check', '127.0.0.1')
  .action(async (port, options) => {
    const result = await checkPort(parseInt(port), options.host);

    if (result.status === 'in-use') {
      console.log(chalk.yellow(`  Port ${port} is in use`));

      // Try to find the process
      const ports = getListeningPorts().filter(p => p.port === parseInt(port));
      if (ports.length > 0) {
        const p = ports[0];
        console.log(chalk.gray(`  PID: ${p.pid} | Command: ${p.command} | User: ${p.user}`));
      }

      process.exit(1);
    } else {
      console.log(chalk.green(`  Port ${port} is available`));
    }
  });

program
  .command('find')
  .description('Find an available port')
  .option('-s, --start <port>', 'Start of range', parseInt, 3000)
  .option('-e, --end <port>', 'End of range', parseInt, 9999)
  .action(async (options) => {
    const port = await findAvailablePort(options.start, options.end);

    if (port) {
      console.log(port); // Just the number, for scripting
    } else {
      console.error(chalk.red(`  No available port in range ${options.start}-${options.end}`));
      process.exit(1);
    }
  });

program
  .command('kill <port>')
  .description('Kill the process listening on a port')
  .option('-f, --force', 'Use SIGKILL instead of SIGTERM')
  .option('-y, --yes', 'Skip confirmation')
  .action((port, options) => {
    const portNum = parseInt(port);
    const ports = getListeningPorts().filter(p => p.port === portNum);

    if (ports.length === 0) {
      console.log(chalk.yellow(`  No process found on port ${port}`));
      return;
    }

    for (const p of ports) {
      const info = getProcessInfo(p.pid);
      console.log(`  Killing PID ${p.pid} (${p.command}) on port ${p.port}`);

      const signal = options.force ? 'SIGKILL' : 'SIGTERM';
      const success = killProcess(p.pid, signal);

      if (success) {
        console.log(chalk.green(`  ✓ Process ${p.pid} killed`));
      } else {
        console.log(chalk.red(`  ✗ Failed to kill process ${p.pid}`));
        process.exit(1);
      }
    }
  });

program
  .command('scan')
  .description('Scan a range of ports')
  .option('-s, --start <port>', 'Start port', parseInt, 1)
  .option('-e, --end <port>', 'End port', parseInt, 1024)
  .option('-h, --host <host>', 'Target host', '127.0.0.1')
  .option('--json', 'Output as JSON')
  .action(async (options) => {
    console.error(chalk.gray(`  Scanning ports ${options.start}-${options.end} on ${options.host}...`));

    const results = await scanRange(options.start, options.end, options.host);

    if (options.json) {
      console.log(JSON.stringify(results, null, 2));
      return;
    }

    if (results.length === 0) {
      console.log(chalk.green('  No open ports found'));
      return;
    }

    for (const r of results) {
      console.log(`  ${chalk.green(r.port)} — ${r.status}`);
    }
    console.log(chalk.gray(`\n  ${results.length} open ports found`));
  });

program
  .command('info <port>')
  .description('Get detailed info about a port\'s process')
  .action((port) => {
    const portNum = parseInt(port);
    const ports = getListeningPorts().filter(p => p.port === portNum);

    if (ports.length === 0) {
      console.log(chalk.yellow(`  No process on port ${port}`));
      process.exit(1);
    }

    for (const p of ports) {
      const info = getProcessInfo(p.pid);
      console.log(chalk.bold(`\n  Port ${p.port}`));
      console.log(`  PID:     ${p.pid}`);
      console.log(`  Command: ${p.command}`);
      console.log(`  User:    ${p.user}`);
      console.log(`  Host:    ${p.host}`);
      if (info) {
        console.log(`  CPU:     ${info.cpu}%`);
        console.log(`  Memory:  ${info.mem}%`);
        console.log(`  Full:    ${info.command}`);
      }
      console.log();
    }
  });

program.parse();
