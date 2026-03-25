#!/usr/bin/env node

/**
 * logparse-cli — Parse, filter, and analyze log files from the terminal
 */

import { Command } from 'commander';
import * as fs from 'fs';
import * as readline from 'readline';
import chalk from 'chalk';
import { detectFormat, getParser, parseLine, LogFormat, ParsedLogEntry } from './parser';
import { matchesFilter, parseDate, FilterOptions } from './filter';
import { computeStats, formatStats } from './stats';
import { colorizeLine, formatAsJSON, formatAsJSONL, formatAsCSV } from './formatter';

const VERSION = '1.0.0';

function readLines(filePath?: string): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const lines: string[] = [];
    const input = filePath ? fs.createReadStream(filePath) : process.stdin;
    const rl = readline.createInterface({ input, crlfDelay: Infinity });
    rl.on('line', line => lines.push(line));
    rl.on('close', () => resolve(lines));
    rl.on('error', reject);
  });
}

function parseAllLines(lines: string[], format?: LogFormat): { entries: ParsedLogEntry[]; detectedFormat: LogFormat } {
  const detectedFormat = format || detectFormat(lines);
  const parser = getParser(detectedFormat);
  const entries = lines
    .filter(l => l.trim().length > 0)
    .map(l => parser(l) || { raw: l, message: l, level: 'unknown' as const });
  return { entries, detectedFormat };
}

const program = new Command();

program
  .name('logparse')
  .description('Parse, filter, and analyze log files from the terminal')
  .version(VERSION);

// ─── analyze ───────────────────────────────────────────────────
program
  .command('analyze')
  .description('Auto-detect log format and show summary')
  .argument('[file]', 'Log file to analyze (or pipe via stdin)')
  .option('-f, --format <format>', 'Force format: apache, nginx, json, syslog')
  .option('-n, --lines <n>', 'Show first N parsed entries', '5')
  .action(async (file: string | undefined, opts: { format?: string; lines: string }) => {
    try {
      const lines = await readLines(file);
      if (lines.length === 0) {
        console.log(chalk.yellow('No input lines.'));
        return;
      }
      const { entries, detectedFormat } = parseAllLines(lines, opts.format as LogFormat | undefined);

      console.log(chalk.bold.cyan(`\nDetected format: `) + chalk.green.bold(detectedFormat));
      console.log(chalk.bold.cyan(`Total lines: `) + chalk.yellow(String(entries.length)));
      console.log('');

      const n = parseInt(opts.lines) || 5;
      console.log(chalk.bold(`First ${n} parsed entries:\n`));
      for (const entry of entries.slice(0, n)) {
        console.log(colorizeLine(entry, chalk));
      }
      console.log('');
    } catch (err: any) {
      console.error(chalk.red(`Error: ${err.message}`));
      process.exit(1);
    }
  });

// ─── filter ────────────────────────────────────────────────────
program
  .command('filter')
  .description('Filter log entries by date, level, or other criteria')
  .argument('[file]', 'Log file (or pipe via stdin)')
  .option('--from <date>', 'Start date (ISO, relative like -1h, or "yesterday")')
  .option('--to <date>', 'End date')
  .option('--level <level>', 'Minimum log level (debug, info, warn, error, crit)')
  .option('--ip <ip>', 'Filter by IP address')
  .option('--method <method>', 'Filter by HTTP method')
  .option('--status <code>', 'Filter by HTTP status code')
  .option('--path <path>', 'Filter by URL path (contains)')
  .option('-v, --invert', 'Invert match')
  .option('-f, --format <format>', 'Force log format')
  .option('-o, --output <format>', 'Output format: text, json, csv, jsonl', 'text')
  .option('-c, --count', 'Only show count of matching lines')
  .action(async (file: string | undefined, opts: any) => {
    try {
      const lines = await readLines(file);
      const { entries } = parseAllLines(lines, opts.format as LogFormat | undefined);

      const filterOpts: FilterOptions = {};
      if (opts.from) filterOpts.from = parseDate(opts.from);
      if (opts.to) filterOpts.to = parseDate(opts.to);
      if (opts.level) filterOpts.level = opts.level;
      if (opts.ip) filterOpts.ip = opts.ip;
      if (opts.method) filterOpts.method = opts.method;
      if (opts.status) filterOpts.status = parseInt(opts.status);
      if (opts.path) filterOpts.path = opts.path;
      if (opts.invert) filterOpts.invert = true;

      const filtered = entries.filter(e => matchesFilter(e, filterOpts));

      if (opts.count) {
        console.log(String(filtered.length));
        return;
      }

      outputEntries(filtered, opts.output);
    } catch (err: any) {
      console.error(chalk.red(`Error: ${err.message}`));
      process.exit(1);
    }
  });

// ─── grep ──────────────────────────────────────────────────────
program
  .command('grep')
  .description('Search log lines with regex pattern')
  .argument('<pattern>', 'Regex pattern to search for')
  .argument('[file]', 'Log file (or pipe via stdin)')
  .option('-i, --ignore-case', 'Case-insensitive search')
  .option('-v, --invert', 'Invert match (show non-matching)')
  .option('-c, --count', 'Only show count of matches')
  .option('-f, --format <format>', 'Force log format')
  .option('-o, --output <format>', 'Output format: text, json, csv, jsonl', 'text')
  .action(async (pattern: string, file: string | undefined, opts: any) => {
    try {
      const lines = await readLines(file);
      const { entries } = parseAllLines(lines, opts.format as LogFormat | undefined);

      const flags = opts.ignoreCase ? 'i' : '';
      const regex = new RegExp(pattern, flags);

      const filtered = entries.filter(e => {
        const matches = regex.test(e.raw);
        return opts.invert ? !matches : matches;
      });

      if (opts.count) {
        console.log(String(filtered.length));
        return;
      }

      // Highlight matches in text mode
      if (opts.output === 'text') {
        for (const entry of filtered) {
          const highlighted = entry.raw.replace(regex, (match: string) => chalk.bgYellow.black(match));
          console.log(highlighted);
        }
      } else {
        outputEntries(filtered, opts.output);
      }
    } catch (err: any) {
      console.error(chalk.red(`Error: ${err.message}`));
      process.exit(1);
    }
  });

// ─── stats ─────────────────────────────────────────────────────
program
  .command('stats')
  .description('Show statistics: level counts, top IPs, busiest hours, etc.')
  .argument('[file]', 'Log file (or pipe via stdin)')
  .option('-f, --format <format>', 'Force log format')
  .option('-n, --top <n>', 'Number of top entries to show', '10')
  .option('-o, --output <format>', 'Output format: text, json', 'text')
  .action(async (file: string | undefined, opts: any) => {
    try {
      const lines = await readLines(file);
      const { entries } = parseAllLines(lines, opts.format as LogFormat | undefined);
      const stats = computeStats(entries, parseInt(opts.top) || 10);

      if (opts.output === 'json') {
        console.log(JSON.stringify(stats, null, 2));
      } else {
        console.log(formatStats(stats, chalk));
      }
    } catch (err: any) {
      console.error(chalk.red(`Error: ${err.message}`));
      process.exit(1);
    }
  });

// ─── top ───────────────────────────────────────────────────────
program
  .command('top')
  .description('Show top entries by field (path, ip, status, method)')
  .argument('[file]', 'Log file (or pipe via stdin)')
  .option('--by <field>', 'Field to rank by: path, ip, status, method, ua', 'path')
  .option('-n, --count <n>', 'Number of entries', '20')
  .option('-f, --format <format>', 'Force log format')
  .action(async (file: string | undefined, opts: any) => {
    try {
      const lines = await readLines(file);
      const { entries } = parseAllLines(lines, opts.format as LogFormat | undefined);
      const n = parseInt(opts.count) || 20;

      const counts = new Map<string, number>();
      for (const entry of entries) {
        let key: string | undefined;
        switch (opts.by) {
          case 'path': key = entry.path; break;
          case 'ip': key = entry.ip; break;
          case 'status': key = entry.status !== undefined ? String(entry.status) : undefined; break;
          case 'method': key = entry.method; break;
          case 'ua': key = entry.userAgent; break;
          default: key = (entry as any)[opts.by]; break;
        }
        if (key) {
          counts.set(key, (counts.get(key) || 0) + 1);
        }
      }

      const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);

      console.log(chalk.bold.cyan(`\nTop ${n} by ${opts.by}:\n`));
      const maxCount = sorted.length > 0 ? sorted[0][1] : 0;
      for (const [key, count] of sorted) {
        const barLen = maxCount > 0 ? Math.round(count / maxCount * 30) : 0;
        const bar = '#'.repeat(barLen);
        const display = key.length > 60 ? key.slice(0, 60) + '...' : key;
        console.log(`  ${String(count).padStart(8)}  ${display.padEnd(63)} ${chalk.blue(bar)}`);
      }
      console.log('');
    } catch (err: any) {
      console.error(chalk.red(`Error: ${err.message}`));
      process.exit(1);
    }
  });

// ─── tail ──────────────────────────────────────────────────────
program
  .command('tail')
  .description('Tail a log file with colorized output')
  .argument('<file>', 'Log file to tail')
  .option('-f, --follow', 'Follow the file (like tail -f)')
  .option('-n, --lines <n>', 'Number of lines to show initially', '20')
  .option('--format <format>', 'Force log format')
  .action(async (file: string, opts: any) => {
    try {
      if (!fs.existsSync(file)) {
        console.error(chalk.red(`File not found: ${file}`));
        process.exit(1);
      }

      // Read last N lines
      const allLines = fs.readFileSync(file, 'utf-8').split('\n').filter(l => l.trim());
      const n = parseInt(opts.lines) || 20;
      const detectedFormat = opts.format || detectFormat(allLines);
      const parser = getParser(detectedFormat as LogFormat);

      const lastLines = allLines.slice(-n);
      for (const line of lastLines) {
        const entry = parser(line) || { raw: line, message: line, level: 'unknown' as const };
        console.log(colorizeLine(entry, chalk));
      }

      if (opts.follow) {
        // Watch for new lines
        let fileSize = fs.statSync(file).size;
        console.log(chalk.dim('\n--- Following (Ctrl+C to stop) ---\n'));

        fs.watchFile(file, { interval: 100 }, () => {
          const newSize = fs.statSync(file).size;
          if (newSize > fileSize) {
            const fd = fs.openSync(file, 'r');
            const buffer = Buffer.alloc(newSize - fileSize);
            fs.readSync(fd, buffer, 0, buffer.length, fileSize);
            fs.closeSync(fd);
            fileSize = newSize;

            const newLines = buffer.toString('utf-8').split('\n').filter(l => l.trim());
            for (const line of newLines) {
              const entry = parser(line) || { raw: line, message: line, level: 'unknown' as const };
              console.log(colorizeLine(entry, chalk));
            }
          }
        });

        // Keep process alive
        process.on('SIGINT', () => {
          fs.unwatchFile(file);
          process.exit(0);
        });
      }
    } catch (err: any) {
      console.error(chalk.red(`Error: ${err.message}`));
      process.exit(1);
    }
  });

// ─── export ────────────────────────────────────────────────────
program
  .command('export')
  .description('Export parsed log entries to JSON, JSONL, or CSV')
  .argument('[file]', 'Log file (or pipe via stdin)')
  .requiredOption('--format <format>', 'Output format: json, jsonl, csv')
  .option('-f, --log-format <format>', 'Force log format')
  .option('-o, --output <file>', 'Output file (default: stdout)')
  .action(async (file: string | undefined, opts: any) => {
    try {
      const lines = await readLines(file);
      const { entries } = parseAllLines(lines, opts.logFormat as LogFormat | undefined);

      let output: string;
      switch (opts.format) {
        case 'json':
          output = formatAsJSON(entries);
          break;
        case 'jsonl':
          output = formatAsJSONL(entries);
          break;
        case 'csv':
          output = formatAsCSV(entries);
          break;
        default:
          console.error(chalk.red(`Unknown format: ${opts.format}. Use json, jsonl, or csv.`));
          process.exit(1);
          return;
      }

      if (opts.output) {
        fs.writeFileSync(opts.output, output + '\n');
        console.error(chalk.green(`Exported ${entries.length} entries to ${opts.output}`));
      } else {
        console.log(output);
      }
    } catch (err: any) {
      console.error(chalk.red(`Error: ${err.message}`));
      process.exit(1);
    }
  });

// ─── output helper ─────────────────────────────────────────────
function outputEntries(entries: ParsedLogEntry[], format: string) {
  switch (format) {
    case 'json':
      console.log(formatAsJSON(entries));
      break;
    case 'jsonl':
      console.log(formatAsJSONL(entries));
      break;
    case 'csv':
      console.log(formatAsCSV(entries));
      break;
    case 'text':
    default:
      for (const entry of entries) {
        console.log(colorizeLine(entry, chalk));
      }
      break;
  }
}

// ─── default action (no subcommand) ────────────────────────────
program.action(() => {
  program.help();
});

program.parse();
