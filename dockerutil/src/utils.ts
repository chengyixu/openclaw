import { execSync, spawn, SpawnOptions } from 'child_process';

// ANSI color helpers
export const c = {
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

export function bold(s: string): string {
  return `${c.bold}${s}${c.reset}`;
}

export function dim(s: string): string {
  return `${c.dim}${s}${c.reset}`;
}

export function color(col: string, s: string): string {
  return `${col}${s}${c.reset}`;
}

/**
 * Run a docker command synchronously and return stdout
 */
export function dockerExec(args: string): string {
  try {
    return execSync(`docker ${args}`, {
      encoding: 'utf-8',
      maxBuffer: 50 * 1024 * 1024,
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();
  } catch (err: any) {
    if (err.stderr) {
      const msg = err.stderr.toString().trim();
      if (msg.includes('Cannot connect to the Docker daemon')) {
        console.error(color(c.red, 'Error: Docker daemon is not running.'));
        process.exit(1);
      }
      if (msg.includes('command not found') || msg.includes('not recognized')) {
        console.error(color(c.red, 'Error: Docker is not installed or not in PATH.'));
        process.exit(1);
      }
    }
    throw err;
  }
}

/**
 * Spawn a docker command with streaming output
 */
export function dockerSpawn(args: string[], opts?: SpawnOptions): ReturnType<typeof spawn> {
  return spawn('docker', args, {
    stdio: 'inherit',
    ...opts,
  });
}

/**
 * Format bytes to human-readable
 */
export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  const val = bytes / Math.pow(1024, i);
  return `${val.toFixed(1)} ${units[i]}`;
}

/**
 * Parse Docker size strings like "1.5GB", "200MB", "50kB"
 */
export function parseDockerSize(sizeStr: string): number {
  const match = sizeStr.trim().match(/^([\d.]+)\s*(B|kB|KB|MB|GB|TB)$/i);
  if (!match) return 0;
  const val = parseFloat(match[1]);
  const unit = match[2].toUpperCase();
  const multipliers: Record<string, number> = {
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
export function printTable(headers: string[], rows: string[][], colColors?: string[]): void {
  const colWidths = headers.map((h, i) => {
    const maxRow = rows.reduce((max, row) => Math.max(max, (row[i] || '').length), 0);
    return Math.max(h.length, maxRow);
  });

  // Header
  const headerLine = headers
    .map((h, i) => color(c.bold + c.cyan, h.padEnd(colWidths[i])))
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
export function header(text: string): void {
  console.log();
  console.log(color(c.bold + c.blue, `=== ${text} ===`));
  console.log();
}

/**
 * Print a success message
 */
export function success(text: string): void {
  console.log(color(c.green, `  [OK] ${text}`));
}

/**
 * Print a warning
 */
export function warn(text: string): void {
  console.log(color(c.yellow, `  [!] ${text}`));
}

/**
 * Print an error
 */
export function error(text: string): void {
  console.error(color(c.red, `  [ERROR] ${text}`));
}

/**
 * Parse --flag=value or --flag value arguments
 */
export function parseFlag(args: string[], flag: string, defaultVal?: string): string | undefined {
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

export function hasFlag(args: string[], flag: string): boolean {
  return args.includes(`--${flag}`) || args.includes(`-${flag}`);
}
