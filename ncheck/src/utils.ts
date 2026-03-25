import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

export function fileExists(filePath: string): boolean {
  try {
    return fs.existsSync(filePath);
  } catch {
    return false;
  }
}

export function readJsonFile<T>(filePath: string): T | null {
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(content) as T;
  } catch {
    return null;
  }
}

export function readFile(filePath: string): string | null {
  try {
    return fs.readFileSync(filePath, 'utf-8');
  } catch {
    return null;
  }
}

export function runCommand(cmd: string, cwd: string): string | null {
  try {
    return execSync(cmd, { cwd, encoding: 'utf-8', timeout: 30000, stdio: ['pipe', 'pipe', 'pipe'] }).trim();
  } catch {
    return null;
  }
}

export function directoryExists(dirPath: string): boolean {
  try {
    return fs.statSync(dirPath).isDirectory();
  } catch {
    return false;
  }
}

export function globSync(dir: string, pattern: string): string[] {
  const results: string[] = [];

  function walk(currentDir: string): void {
    try {
      const entries = fs.readdirSync(currentDir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(currentDir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name !== 'node_modules' && entry.name !== '.git' && entry.name !== 'dist') {
            walk(fullPath);
          }
        } else if (matchPattern(entry.name, pattern)) {
          results.push(fullPath);
        }
      }
    } catch {
      // skip unreadable directories
    }
  }

  walk(dir);
  return results;
}

function matchPattern(filename: string, pattern: string): boolean {
  // Simple glob matching for common patterns
  const regex = pattern
    .replace(/\./g, '\\.')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.');
  return new RegExp(`^${regex}$`).test(filename);
}

// Color helpers for terminal output
export const colors = {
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
  bgRed: '\x1b[41m',
  bgGreen: '\x1b[42m',
  bgYellow: '\x1b[43m',
  bgBlue: '\x1b[44m',
};

export function colorize(text: string, ...codes: string[]): string {
  if (!process.stdout.isTTY) return text;
  return codes.join('') + text + colors.reset;
}

export function scoreToGrade(score: number): string {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
}

export function gradeColor(grade: string): string {
  switch (grade) {
    case 'A': return colors.green;
    case 'B': return colors.cyan;
    case 'C': return colors.yellow;
    case 'D': return colors.magenta;
    case 'F': return colors.red;
    default: return colors.white;
  }
}

export function statusIcon(status: string): string {
  if (!process.stdout.isTTY) {
    switch (status) {
      case 'pass': return '[PASS]';
      case 'warn': return '[WARN]';
      case 'fail': return '[FAIL]';
      case 'skip': return '[SKIP]';
      default: return '[????]';
    }
  }
  switch (status) {
    case 'pass': return colorize(' PASS ', colors.bgGreen, colors.bold);
    case 'warn': return colorize(' WARN ', colors.bgYellow, colors.bold);
    case 'fail': return colorize(' FAIL ', colors.bgRed, colors.bold);
    case 'skip': return colorize(' SKIP ', colors.dim);
    default: return '      ';
  }
}
