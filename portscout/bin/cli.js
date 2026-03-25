#!/usr/bin/env node
'use strict';

const { program } = require('commander');
const { execSync, exec } = require('child_process');
const net = require('net');

let chalk;
try {
  chalk = require('chalk');
} catch (e) {
  chalk = { red: s => s, green: s => s, yellow: s => s, cyan: s => s, bold: s => s, gray: s => s, blue: s => s };
}

const pkg = require('../package.json');

const WELL_KNOWN = {
  21: 'FTP', 22: 'SSH', 23: 'Telnet', 25: 'SMTP', 53: 'DNS',
  80: 'HTTP', 110: 'POP3', 143: 'IMAP', 443: 'HTTPS', 465: 'SMTPS',
  587: 'SMTP/TLS', 993: 'IMAPS', 995: 'POP3S', 3000: 'Dev Server',
  3306: 'MySQL', 3389: 'RDP', 4200: 'Angular', 5000: 'Flask/Dev',
  5173: 'Vite', 5432: 'PostgreSQL', 5900: 'VNC', 6379: 'Redis',
  6443: 'Kubernetes', 8000: 'Django/Dev', 8080: 'HTTP Alt',
  8443: 'HTTPS Alt', 8888: 'Jupyter', 9000: 'PHP-FPM/SonarQube',
  9200: 'Elasticsearch', 9300: 'Elasticsearch Cluster',
  27017: 'MongoDB', 27018: 'MongoDB', 5601: 'Kibana',
};

function getProcessOnPort(port) {
  try {
    const platform = process.platform;
    let cmd;
    if (platform === 'darwin' || platform === 'linux') {
      cmd = `lsof -ti:${port} -sTCP:LISTEN 2>/dev/null`;
    } else {
      cmd = `netstat -ano | findstr :${port}`;
    }
    const pid = execSync(cmd, { encoding: 'utf8' }).trim().split('\n')[0];
    if (!pid) return null;

    let name = 'unknown';
    try {
      if (platform === 'darwin' || platform === 'linux') {
        name = execSync(`ps -p ${pid} -o comm= 2>/dev/null`, { encoding: 'utf8' }).trim();
      }
    } catch (_) {}

    return { pid, name };
  } catch (_) {
    return null;
  }
}

function checkPort(port) {
  return new Promise(resolve => {
    const socket = new net.Socket();
    socket.setTimeout(300);
    socket.on('connect', () => { socket.destroy(); resolve(true); });
    socket.on('timeout', () => { socket.destroy(); resolve(false); });
    socket.on('error', () => resolve(false));
    socket.connect(port, '127.0.0.1');
  });
}

async function scanPorts(startPort, endPort, options) {
  console.log(chalk.bold(`\nportscout — scanning ports ${startPort}${endPort !== startPort ? `-${endPort}` : ''}\n`));

  const ports = [];
  for (let p = startPort; p <= endPort; p++) ports.push(p);

  const results = [];
  const batchSize = options.concurrency || 50;

  for (let i = 0; i < ports.length; i += batchSize) {
    const batch = ports.slice(i, i + batchSize);
    const checks = await Promise.all(batch.map(async p => {
      const open = await checkPort(p);
      if (open) {
        const proc = getProcessOnPort(p);
        const service = WELL_KNOWN[p] || '';
        return { port: p, open, proc, service };
      }
      return null;
    }));
    results.push(...checks.filter(Boolean));
  }

  if (results.length === 0) {
    console.log(chalk.green('No open ports found in range.\n'));
    return;
  }

  console.log(chalk.cyan(`Found ${results.length} open port(s):\n`));
  const header = `${'PORT'.padEnd(8)} ${'SERVICE'.padEnd(16)} ${'PID'.padEnd(8)} PROCESS`;
  console.log(chalk.bold(header));
  console.log('-'.repeat(50));

  for (const r of results) {
    const portStr = chalk.yellow(String(r.port).padEnd(8));
    const svcStr = (r.service || '').padEnd(16);
    const pidStr = r.proc ? String(r.proc.pid).padEnd(8) : ''.padEnd(8);
    const procStr = r.proc ? r.proc.name : chalk.gray('(unknown)');
    console.log(`${portStr} ${svcStr} ${pidStr} ${procStr}`);
  }
  console.log('');
}

function killPort(port) {
  console.log(chalk.bold(`\nportscout — killing process on port ${port}\n`));
  const proc = getProcessOnPort(port);
  if (!proc) {
    console.log(chalk.yellow(`No process found listening on port ${port}`));
    process.exit(0);
  }
  console.log(`Found: PID ${chalk.cyan(proc.pid)} (${proc.name})`);
  try {
    execSync(`kill -9 ${proc.pid}`);
    console.log(chalk.green(`Killed PID ${proc.pid} successfully.\n`));
  } catch (e) {
    console.error(chalk.red(`Failed to kill PID ${proc.pid}: ${e.message}`));
    process.exit(1);
  }
}

function whoPort(port) {
  console.log(chalk.bold(`\nportscout — who is on port ${port}?\n`));
  const proc = getProcessOnPort(port);
  if (!proc) {
    console.log(chalk.yellow(`No process listening on port ${port}\n`));
    process.exit(0);
  }
  const service = WELL_KNOWN[port] ? ` (${WELL_KNOWN[port]})` : '';
  console.log(`Port ${chalk.yellow(port)}${service}:`);
  console.log(`  PID:     ${chalk.cyan(proc.pid)}`);
  console.log(`  Process: ${chalk.green(proc.name)}\n`);
}

program
  .name('portscout')
  .description('Scan ports, identify processes, kill by port number')
  .version(pkg.version);

program
  .command('scan [range]')
  .description('Scan a port or port range (e.g. 3000 or 3000-4000 or "common")')
  .option('-c, --concurrency <n>', 'Parallel checks', '100')
  .action(async (range, options) => {
    let start, end;
    if (!range || range === 'common') {
      const commonPorts = [21,22,23,25,53,80,110,143,443,3000,3306,4200,5000,5173,5432,6379,8000,8080,8443,8888,9000,9200,27017];
      console.log(chalk.bold('\nportscout — scanning common dev ports\n'));
      const results = [];
      for (const p of commonPorts) {
        const open = await checkPort(p);
        if (open) {
          const proc = getProcessOnPort(p);
          const service = WELL_KNOWN[p] || '';
          results.push({ port: p, proc, service });
        }
      }
      if (results.length === 0) {
        console.log(chalk.green('No common ports in use.\n'));
        return;
      }
      console.log(chalk.cyan(`Found ${results.length} open port(s):\n`));
      for (const r of results) {
        const portStr = chalk.yellow(String(r.port).padEnd(8));
        const svcStr = (r.service || '').padEnd(16);
        const pidStr = r.proc ? String(r.proc.pid).padEnd(8) : ''.padEnd(8);
        const procStr = r.proc ? r.proc.name : chalk.gray('(unknown)');
        console.log(`${portStr} ${svcStr} ${pidStr} ${procStr}`);
      }
      console.log('');
      return;
    }
    if (range.includes('-')) {
      [start, end] = range.split('-').map(Number);
    } else {
      start = end = Number(range);
    }
    if (isNaN(start) || isNaN(end) || start < 1 || end > 65535) {
      console.error(chalk.red('Invalid port range. Use 1-65535.'));
      process.exit(1);
    }
    await scanPorts(start, end, { concurrency: Number(options.concurrency) });
  });

program
  .command('kill <port>')
  .description('Kill the process listening on a port')
  .action(port => killPort(Number(port)));

program
  .command('who <port>')
  .description('Show what process is using a port')
  .action(port => whoPort(Number(port)));

program.parse();
