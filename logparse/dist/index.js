#!/usr/bin/env node
"use strict";
/**
 * logparse-cli — Parse, filter, and analyze log files from the terminal
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const commander_1 = require("commander");
const fs = __importStar(require("fs"));
const readline = __importStar(require("readline"));
const chalk_1 = __importDefault(require("chalk"));
const parser_1 = require("./parser");
const filter_1 = require("./filter");
const stats_1 = require("./stats");
const formatter_1 = require("./formatter");
const VERSION = '1.0.0';
function readLines(filePath) {
    return new Promise((resolve, reject) => {
        const lines = [];
        const input = filePath ? fs.createReadStream(filePath) : process.stdin;
        const rl = readline.createInterface({ input, crlfDelay: Infinity });
        rl.on('line', line => lines.push(line));
        rl.on('close', () => resolve(lines));
        rl.on('error', reject);
    });
}
function parseAllLines(lines, format) {
    const detectedFormat = format || (0, parser_1.detectFormat)(lines);
    const parser = (0, parser_1.getParser)(detectedFormat);
    const entries = lines
        .filter(l => l.trim().length > 0)
        .map(l => parser(l) || { raw: l, message: l, level: 'unknown' });
    return { entries, detectedFormat };
}
const program = new commander_1.Command();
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
    .action(async (file, opts) => {
    try {
        const lines = await readLines(file);
        if (lines.length === 0) {
            console.log(chalk_1.default.yellow('No input lines.'));
            return;
        }
        const { entries, detectedFormat } = parseAllLines(lines, opts.format);
        console.log(chalk_1.default.bold.cyan(`\nDetected format: `) + chalk_1.default.green.bold(detectedFormat));
        console.log(chalk_1.default.bold.cyan(`Total lines: `) + chalk_1.default.yellow(String(entries.length)));
        console.log('');
        const n = parseInt(opts.lines) || 5;
        console.log(chalk_1.default.bold(`First ${n} parsed entries:\n`));
        for (const entry of entries.slice(0, n)) {
            console.log((0, formatter_1.colorizeLine)(entry, chalk_1.default));
        }
        console.log('');
    }
    catch (err) {
        console.error(chalk_1.default.red(`Error: ${err.message}`));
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
    .action(async (file, opts) => {
    try {
        const lines = await readLines(file);
        const { entries } = parseAllLines(lines, opts.format);
        const filterOpts = {};
        if (opts.from)
            filterOpts.from = (0, filter_1.parseDate)(opts.from);
        if (opts.to)
            filterOpts.to = (0, filter_1.parseDate)(opts.to);
        if (opts.level)
            filterOpts.level = opts.level;
        if (opts.ip)
            filterOpts.ip = opts.ip;
        if (opts.method)
            filterOpts.method = opts.method;
        if (opts.status)
            filterOpts.status = parseInt(opts.status);
        if (opts.path)
            filterOpts.path = opts.path;
        if (opts.invert)
            filterOpts.invert = true;
        const filtered = entries.filter(e => (0, filter_1.matchesFilter)(e, filterOpts));
        if (opts.count) {
            console.log(String(filtered.length));
            return;
        }
        outputEntries(filtered, opts.output);
    }
    catch (err) {
        console.error(chalk_1.default.red(`Error: ${err.message}`));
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
    .action(async (pattern, file, opts) => {
    try {
        const lines = await readLines(file);
        const { entries } = parseAllLines(lines, opts.format);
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
                const highlighted = entry.raw.replace(regex, (match) => chalk_1.default.bgYellow.black(match));
                console.log(highlighted);
            }
        }
        else {
            outputEntries(filtered, opts.output);
        }
    }
    catch (err) {
        console.error(chalk_1.default.red(`Error: ${err.message}`));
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
    .action(async (file, opts) => {
    try {
        const lines = await readLines(file);
        const { entries } = parseAllLines(lines, opts.format);
        const stats = (0, stats_1.computeStats)(entries, parseInt(opts.top) || 10);
        if (opts.output === 'json') {
            console.log(JSON.stringify(stats, null, 2));
        }
        else {
            console.log((0, stats_1.formatStats)(stats, chalk_1.default));
        }
    }
    catch (err) {
        console.error(chalk_1.default.red(`Error: ${err.message}`));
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
    .action(async (file, opts) => {
    try {
        const lines = await readLines(file);
        const { entries } = parseAllLines(lines, opts.format);
        const n = parseInt(opts.count) || 20;
        const counts = new Map();
        for (const entry of entries) {
            let key;
            switch (opts.by) {
                case 'path':
                    key = entry.path;
                    break;
                case 'ip':
                    key = entry.ip;
                    break;
                case 'status':
                    key = entry.status !== undefined ? String(entry.status) : undefined;
                    break;
                case 'method':
                    key = entry.method;
                    break;
                case 'ua':
                    key = entry.userAgent;
                    break;
                default:
                    key = entry[opts.by];
                    break;
            }
            if (key) {
                counts.set(key, (counts.get(key) || 0) + 1);
            }
        }
        const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
        console.log(chalk_1.default.bold.cyan(`\nTop ${n} by ${opts.by}:\n`));
        const maxCount = sorted.length > 0 ? sorted[0][1] : 0;
        for (const [key, count] of sorted) {
            const barLen = maxCount > 0 ? Math.round(count / maxCount * 30) : 0;
            const bar = '#'.repeat(barLen);
            const display = key.length > 60 ? key.slice(0, 60) + '...' : key;
            console.log(`  ${String(count).padStart(8)}  ${display.padEnd(63)} ${chalk_1.default.blue(bar)}`);
        }
        console.log('');
    }
    catch (err) {
        console.error(chalk_1.default.red(`Error: ${err.message}`));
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
    .action(async (file, opts) => {
    try {
        if (!fs.existsSync(file)) {
            console.error(chalk_1.default.red(`File not found: ${file}`));
            process.exit(1);
        }
        // Read last N lines
        const allLines = fs.readFileSync(file, 'utf-8').split('\n').filter(l => l.trim());
        const n = parseInt(opts.lines) || 20;
        const detectedFormat = opts.format || (0, parser_1.detectFormat)(allLines);
        const parser = (0, parser_1.getParser)(detectedFormat);
        const lastLines = allLines.slice(-n);
        for (const line of lastLines) {
            const entry = parser(line) || { raw: line, message: line, level: 'unknown' };
            console.log((0, formatter_1.colorizeLine)(entry, chalk_1.default));
        }
        if (opts.follow) {
            // Watch for new lines
            let fileSize = fs.statSync(file).size;
            console.log(chalk_1.default.dim('\n--- Following (Ctrl+C to stop) ---\n'));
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
                        const entry = parser(line) || { raw: line, message: line, level: 'unknown' };
                        console.log((0, formatter_1.colorizeLine)(entry, chalk_1.default));
                    }
                }
            });
            // Keep process alive
            process.on('SIGINT', () => {
                fs.unwatchFile(file);
                process.exit(0);
            });
        }
    }
    catch (err) {
        console.error(chalk_1.default.red(`Error: ${err.message}`));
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
    .action(async (file, opts) => {
    try {
        const lines = await readLines(file);
        const { entries } = parseAllLines(lines, opts.logFormat);
        let output;
        switch (opts.format) {
            case 'json':
                output = (0, formatter_1.formatAsJSON)(entries);
                break;
            case 'jsonl':
                output = (0, formatter_1.formatAsJSONL)(entries);
                break;
            case 'csv':
                output = (0, formatter_1.formatAsCSV)(entries);
                break;
            default:
                console.error(chalk_1.default.red(`Unknown format: ${opts.format}. Use json, jsonl, or csv.`));
                process.exit(1);
                return;
        }
        if (opts.output) {
            fs.writeFileSync(opts.output, output + '\n');
            console.error(chalk_1.default.green(`Exported ${entries.length} entries to ${opts.output}`));
        }
        else {
            console.log(output);
        }
    }
    catch (err) {
        console.error(chalk_1.default.red(`Error: ${err.message}`));
        process.exit(1);
    }
});
// ─── output helper ─────────────────────────────────────────────
function outputEntries(entries, format) {
    switch (format) {
        case 'json':
            console.log((0, formatter_1.formatAsJSON)(entries));
            break;
        case 'jsonl':
            console.log((0, formatter_1.formatAsJSONL)(entries));
            break;
        case 'csv':
            console.log((0, formatter_1.formatAsCSV)(entries));
            break;
        case 'text':
        default:
            for (const entry of entries) {
                console.log((0, formatter_1.colorizeLine)(entry, chalk_1.default));
            }
            break;
    }
}
// ─── default action (no subcommand) ────────────────────────────
program.action(() => {
    program.help();
});
program.parse();
//# sourceMappingURL=index.js.map