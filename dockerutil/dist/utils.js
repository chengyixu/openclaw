"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.c = void 0;
exports.bold = bold;
exports.dim = dim;
exports.color = color;
exports.dockerExec = dockerExec;
exports.dockerSpawn = dockerSpawn;
exports.formatBytes = formatBytes;
exports.parseDockerSize = parseDockerSize;
exports.printTable = printTable;
exports.header = header;
exports.success = success;
exports.warn = warn;
exports.error = error;
exports.parseFlag = parseFlag;
exports.hasFlag = hasFlag;
const child_process_1 = require("child_process");
// ANSI color helpers
exports.c = {
    reset: '\x1b[0m',
    bold: '\x1b[1m',
    dim: '\x1b[2m',
    red: '\x1b[31m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    magenta: '\x1b[35m',
    cyan: '\x1b[36m',
    white: '\x1b[37m',
    gray: '\x1b[90m',
    bgRed: '\x1b[41m',
    bgGreen: '\x1b[42m',
    bgYellow: '\x1b[43m',
    bgBlue: '\x1b[44m',
};
function bold(s) {
    return `${exports.c.bold}${s}${exports.c.reset}`;
}
function dim(s) {
    return `${exports.c.dim}${s}${exports.c.reset}`;
}
function color(col, s) {
    return `${col}${s}${exports.c.reset}`;
}
/**
 * Run a docker command synchronously and return stdout
 */
function dockerExec(args) {
    try {
        return (0, child_process_1.execSync)(`docker ${args}`, {
            encoding: 'utf-8',
            maxBuffer: 50 * 1024 * 1024,
            stdio: ['pipe', 'pipe', 'pipe'],
        }).trim();
    }
    catch (err) {
        if (err.stderr) {
            const msg = err.stderr.toString().trim();
            if (msg.includes('Cannot connect to the Docker daemon')) {
                console.error(color(exports.c.red, 'Error: Docker daemon is not running.'));
                process.exit(1);
            }
            if (msg.includes('command not found') || msg.includes('not recognized')) {
                console.error(color(exports.c.red, 'Error: Docker is not installed or not in PATH.'));
                process.exit(1);
            }
        }
        throw err;
    }
}
/**
 * Spawn a docker command with streaming output
 */
function dockerSpawn(args, opts) {
    return (0, child_process_1.spawn)('docker', args, {
        stdio: 'inherit',
        ...opts,
    });
}
/**
 * Format bytes to human-readable
 */
function formatBytes(bytes) {
    if (bytes === 0)
        return '0 B';
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    const val = bytes / Math.pow(1024, i);
    return `${val.toFixed(1)} ${units[i]}`;
}
/**
 * Parse Docker size strings like "1.5GB", "200MB", "50kB"
 */
function parseDockerSize(sizeStr) {
    const match = sizeStr.trim().match(/^([\d.]+)\s*(B|kB|KB|MB|GB|TB)$/i);
    if (!match)
        return 0;
    const val = parseFloat(match[1]);
    const unit = match[2].toUpperCase();
    const multipliers = {
        B: 1,
        KB: 1024,
        MB: 1024 ** 2,
        GB: 1024 ** 3,
        TB: 1024 ** 4,
    };
    return val * (multipliers[unit] || 1);
}
/**
 * Print a simple table with column alignment
 */
function printTable(headers, rows, colColors) {
    const colWidths = headers.map((h, i) => {
        const maxRow = rows.reduce((max, row) => Math.max(max, (row[i] || '').length), 0);
        return Math.max(h.length, maxRow);
    });
    // Header
    const headerLine = headers
        .map((h, i) => color(exports.c.bold + exports.c.cyan, h.padEnd(colWidths[i])))
        .join('  ');
    console.log(headerLine);
    console.log(dim('-'.repeat(colWidths.reduce((a, b) => a + b + 2, -2))));
    // Rows
    for (const row of rows) {
        const line = row
            .map((cell, i) => {
            const col = colColors?.[i] || '';
            const padded = (cell || '').padEnd(colWidths[i]);
            return col ? color(col, padded) : padded;
        })
            .join('  ');
        console.log(line);
    }
}
/**
 * Print a section header
 */
function header(text) {
    console.log();
    console.log(color(exports.c.bold + exports.c.blue, `=== ${text} ===`));
    console.log();
}
/**
 * Print a success message
 */
function success(text) {
    console.log(color(exports.c.green, `  [OK] ${text}`));
}
/**
 * Print a warning
 */
function warn(text) {
    console.log(color(exports.c.yellow, `  [!] ${text}`));
}
/**
 * Print an error
 */
function error(text) {
    console.error(color(exports.c.red, `  [ERROR] ${text}`));
}
/**
 * Parse --flag=value or --flag value arguments
 */
function parseFlag(args, flag, defaultVal) {
    for (let i = 0; i < args.length; i++) {
        if (args[i] === `--${flag}` && i + 1 < args.length) {
            return args[i + 1];
        }
        if (args[i].startsWith(`--${flag}=`)) {
            return args[i].split('=').slice(1).join('=');
        }
    }
    return defaultVal;
}
function hasFlag(args, flag) {
    return args.includes(`--${flag}`) || args.includes(`-${flag}`);
}
//# sourceMappingURL=utils.js.map