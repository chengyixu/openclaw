// Chalk v5 is ESM-only, so we use a simple color implementation for CommonJS compatibility
const supportsColor = process.stdout.isTTY && process.env.TERM !== 'dumb' && !process.env.NO_COLOR;

function colorize(code: number, text: string): string {
  if (!supportsColor) return text;
  return `\x1b[${code}m${text}\x1b[0m`;
}

export const colors = {
  green: (t: string) => colorize(32, t),
  yellow: (t: string) => colorize(33, t),
  red: (t: string) => colorize(31, t),
  cyan: (t: string) => colorize(36, t),
  gray: (t: string) => colorize(90, t),
  bold: (t: string) => colorize(1, t),
  dim: (t: string) => colorize(2, t),
  magenta: (t: string) => colorize(35, t),
  white: (t: string) => colorize(37, t),
};

export function padRight(str: string, len: number): string {
  if (str.length >= len) return str;
  return str + ' '.repeat(len - str.length);
}

export function truncate(str: string, max: number): string {
  if (str.length <= max) return str;
  return str.substring(0, max - 1) + '\u2026';
}
