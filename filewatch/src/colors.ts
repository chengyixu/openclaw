/**
 * Minimal ANSI color helpers — no dependencies.
 */

const ESC = '\x1b[';
const RESET = `${ESC}0m`;

function wrap(code: string, text: string): string {
  return `${ESC}${code}m${text}${RESET}`;
}

export const colors = {
  red:     (t: string) => wrap('31', t),
  green:   (t: string) => wrap('32', t),
  yellow:  (t: string) => wrap('33', t),
  blue:    (t: string) => wrap('34', t),
  magenta: (t: string) => wrap('35', t),
  cyan:    (t: string) => wrap('36', t),
  gray:    (t: string) => wrap('90', t),
  bold:    (t: string) => wrap('1', t),
  dim:     (t: string) => wrap('2', t),
};

export function timestamp(): string {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  const s = String(now.getSeconds()).padStart(2, '0');
  const ms = String(now.getMilliseconds()).padStart(3, '0');
  return colors.gray(`[${h}:${m}:${s}.${ms}]`);
}

export function log(message: string): void {
  console.log(`${timestamp()} ${message}`);
}

export function logError(message: string): void {
  console.error(`${timestamp()} ${colors.red(message)}`);
}
