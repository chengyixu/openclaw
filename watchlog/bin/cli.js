#!/usr/bin/env node

'use strict';

const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { program } = require('commander');
const chalk = require('chalk');

const VERSION = '1.0.0';

program
  .name('watchlog')
  .version(VERSION)
  .description('Tail log files with syntax highlighting, grep filtering, and level filtering')
  .argument('[file]', 'Log file to watch (stdin if omitted)')
  .option('-n, --lines <n>', 'Number of lines to show initially', '20')
  .option('-g, --grep <pattern>', 'Only show lines matching pattern (regex)')
  .option('-l, --level <level>', 'Filter by log level: error|warn|info|debug')
  .option('-f, --follow', 'Follow file (like tail -f)', false)
  .option('--no-color', 'Disable colored output')
  .option('--json', 'Try to parse and pretty-print JSON log lines')
  .option('-t, --timestamps', 'Highlight timestamps')
  .option('-q, --quiet', 'Do not show header')
  .parse(process.argv);

const opts = program.opts();
const [logFile] = program.args;

const LEVEL_PATTERNS = {
  error: /\b(error|err|fatal|critical|exception|traceback|panic)\b/i,
  warn: /\b(warn|warning|caution|deprecated)\b/i,
  info: /\b(info|information|notice|success)\b/i,
  debug: /\b(debug|trace|verbose)\b/i,
};

const LEVEL_COLORS = {
  error: chalk.red,
  warn: chalk.yellow,
  info: chalk.cyan,
  debug: chalk.gray,
};

function detectLevel(line) {
  for (const [level, pattern] of Object.entries(LEVEL_PATTERNS)) {
    if (pattern.test(line)) return level;
  }
  return null;
}

function highlightLine(line) {
  // Try JSON parsing
  if (opts.json) {
    const trimmed = line.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        const obj = JSON.parse(trimmed);
        const level = (obj.level || obj.severity || obj.lvl || '').toLowerCase();
        const msg = obj.message || obj.msg || '';
        const time = obj.time || obj.timestamp || obj.ts || '';
        const colorFn = LEVEL_COLORS[level] || chalk.white;

        let out = '';
        if (time) out += chalk.gray(time + ' ');
        if (level) out += colorFn('[' + level.toUpperCase() + '] ');
        if (msg) out += colorFn.bold(msg);

        // Print remaining fields
        const extra = { ...obj };
        delete extra.level; delete extra.severity; delete extra.lvl;
        delete extra.message; delete extra.msg;
        delete extra.time; delete extra.timestamp; delete extra.ts;

        const extraKeys = Object.keys(extra);
        if (extraKeys.length > 0) {
          out += chalk.gray(' ' + extraKeys.map(k => `${k}=${JSON.stringify(extra[k])}`).join(' '));
        }

        return out || highlightRaw(line);
      } catch {}
    }
  }

  return highlightRaw(line);
}

function highlightRaw(line) {
  const level = detectLevel(line);

  let colored = line;

  // Highlight timestamps
  if (opts.timestamps !== false) {
    colored = colored.replace(
      /\b(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)\b/g,
      (m) => chalk.gray(m)
    );
    colored = colored.replace(
      /\b(\d{1,2}\/\w{3}\/\d{4}:\d{2}:\d{2}:\d{2})\b/g,
      (m) => chalk.gray(m)
    );
  }

  // Highlight HTTP status codes
  colored = colored.replace(/\b([1-5]\d{2})\b/g, (m, code) => {
    const n = parseInt(code);
    if (n >= 500) return chalk.bgRed.white(m);
    if (n >= 400) return chalk.red(m);
    if (n >= 300) return chalk.yellow(m);
    if (n >= 200) return chalk.green(m);
    return m;
  });

  // Highlight IP addresses
  colored = colored.replace(/\b(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})\b/g, chalk.cyan('$1'));

  // Highlight URLs
  colored = colored.replace(/https?:\/\/[^\s"']+/g, (m) => chalk.blue.underline(m));

  // Highlight quoted strings
  colored = colored.replace(/"([^"]+)"/g, (m, s) => chalk.white('"' + s + '"'));

  // Apply level colors to the whole line
  if (level) {
    const colorFn = LEVEL_COLORS[level];
    if (level === 'error') {
      return chalk.bgRed.white(line.slice(0, 8)) + colorFn(line.slice(8));
    }
    return colorFn(colored);
  }

  return colored;
}

function shouldShow(line) {
  // Level filter
  if (opts.level) {
    const levels = opts.level.split(',').map(l => l.trim().toLowerCase());
    const lineLevel = detectLevel(line);
    if (!lineLevel || !levels.includes(lineLevel)) return false;
  }

  // Grep filter
  if (opts.grep) {
    try {
      const regex = new RegExp(opts.grep, 'i');
      if (!regex.test(line)) return false;
    } catch {
      if (!line.toLowerCase().includes(opts.grep.toLowerCase())) return false;
    }
  }

  return true;
}

function printLine(line) {
  if (!line.trim()) return;
  if (!shouldShow(line)) return;
  console.log(highlightLine(line));
}

async function tailFile(filePath, nLines) {
  return new Promise((resolve, reject) => {
    try {
      const stat = fs.statSync(filePath);
      const fileSize = stat.size;

      if (fileSize === 0) {
        resolve(0);
        return;
      }

      // Read last nLines by seeking from end
      const CHUNK = 4096;
      const chunks = [];
      let bytesRead = 0;
      let linesFound = 0;

      const fd = fs.openSync(filePath, 'r');

      while (linesFound < nLines + 1 && bytesRead < fileSize) {
        const toRead = Math.min(CHUNK, fileSize - bytesRead);
        const buf = Buffer.alloc(toRead);
        const pos = fileSize - bytesRead - toRead;
        fs.readSync(fd, buf, 0, toRead, pos);
        chunks.unshift(buf.toString('utf8'));
        bytesRead += toRead;
        linesFound = chunks.join('').split('\n').length;
      }

      fs.closeSync(fd);

      const content = chunks.join('');
      const lines = content.split('\n');
      const tail = lines.slice(Math.max(0, lines.length - nLines));

      for (const line of tail) {
        printLine(line);
      }

      resolve(fileSize);
    } catch (err) {
      reject(err);
    }
  });
}

async function watchFile(filePath, startPos) {
  let pos = startPos;

  fs.watch(filePath, { persistent: true }, (eventType) => {
    if (eventType !== 'change') return;

    try {
      const stat = fs.statSync(filePath);
      const newSize = stat.size;

      if (newSize < pos) {
        // File was truncated/rotated
        console.log(chalk.gray('\n--- File truncated, starting from beginning ---\n'));
        pos = 0;
      }

      if (newSize > pos) {
        const buf = Buffer.alloc(newSize - pos);
        const fd = fs.openSync(filePath, 'r');
        fs.readSync(fd, buf, 0, newSize - pos, pos);
        fs.closeSync(fd);

        const newContent = buf.toString('utf8');
        const lines = newContent.split('\n');

        for (const line of lines) {
          printLine(line);
        }

        pos = newSize;
      }
    } catch {}
  });
}

async function readStdin() {
  const rl = readline.createInterface({ input: process.stdin });
  rl.on('line', (line) => {
    printLine(line);
  });
  return new Promise(resolve => rl.on('close', resolve));
}

async function main() {
  if (!opts.quiet) {
    console.log(chalk.bold.blue('\n  watchlog-cli v' + VERSION));
    if (logFile) {
      console.log(chalk.gray('  File: ') + chalk.white(logFile));
    } else {
      console.log(chalk.gray('  Reading from stdin...'));
    }
    if (opts.grep) console.log(chalk.gray('  Filter: ') + chalk.yellow(opts.grep));
    if (opts.level) console.log(chalk.gray('  Level: ') + chalk.cyan(opts.level));
    console.log();
  }

  if (!logFile) {
    // Read from stdin
    await readStdin();
    return;
  }

  const resolvedPath = path.resolve(process.cwd(), logFile);

  if (!fs.existsSync(resolvedPath)) {
    console.error(chalk.red(`Error: File not found: ${logFile}`));
    process.exit(1);
  }

  const nLines = parseInt(opts.lines) || 20;
  const filePos = await tailFile(resolvedPath, nLines);

  if (opts.follow) {
    console.log(chalk.gray('\n--- Watching for changes (Ctrl+C to stop) ---\n'));
    watchFile(resolvedPath, filePos);

    // Keep process alive
    process.stdin.resume();
    process.on('SIGINT', () => {
      console.log(chalk.gray('\n\n  Stopped watching.\n'));
      process.exit(0);
    });
  }
}

main().catch(err => {
  console.error(chalk.red('Error: ' + err.message));
  process.exit(1);
});
