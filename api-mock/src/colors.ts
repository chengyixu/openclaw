// ANSI color helpers — zero dependencies

function wrap(code: string, s: string): string {
  return `\x1b[${code}m${s}\x1b[0m`;
}

export const c = {
  reset: '\x1b[0m' as string,
  bold: (s: string): string => wrap('1', s),
  dim: (s: string): string => wrap('2', s),

  red: (s: string): string => wrap('31', s),
  green: (s: string): string => wrap('32', s),
  yellow: (s: string): string => wrap('33', s),
  blue: (s: string): string => wrap('34', s),
  magenta: (s: string): string => wrap('35', s),
  cyan: (s: string): string => wrap('36', s),
  gray: (s: string): string => wrap('90', s),
  white: (s: string): string => wrap('37', s),

  bgRed: (s: string): string => `\x1b[41m\x1b[37m${s}\x1b[0m`,
  bgGreen: (s: string): string => `\x1b[42m\x1b[30m${s}\x1b[0m`,
  bgYellow: (s: string): string => `\x1b[43m\x1b[30m${s}\x1b[0m`,
  bgBlue: (s: string): string => `\x1b[44m\x1b[37m${s}\x1b[0m`,
  bgCyan: (s: string): string => `\x1b[46m\x1b[30m${s}\x1b[0m`,
};

export function methodColor(method: string): string {
  switch (method.toUpperCase()) {
    case 'GET':    return c.green(method);
    case 'POST':   return c.yellow(method);
    case 'PUT':    return c.blue(method);
    case 'PATCH':  return c.cyan(method);
    case 'DELETE': return c.red(method);
    default:       return c.white(method);
  }
}

export function statusColor(status: number): string {
  if (status < 300) return c.green(String(status));
  if (status < 400) return c.yellow(String(status));
  if (status < 500) return c.red(String(status));
  return c.bgRed(` ${status} `);
}
