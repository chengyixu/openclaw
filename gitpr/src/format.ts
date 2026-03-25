const COLORS = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  magenta: "\x1b[35m",
  cyan: "\x1b[36m",
  white: "\x1b[37m",
  gray: "\x1b[90m",
};

export function bold(s: string): string {
  return `${COLORS.bold}${s}${COLORS.reset}`;
}

export function dim(s: string): string {
  return `${COLORS.dim}${s}${COLORS.reset}`;
}

export function green(s: string): string {
  return `${COLORS.green}${s}${COLORS.reset}`;
}

export function red(s: string): string {
  return `${COLORS.red}${s}${COLORS.reset}`;
}

export function yellow(s: string): string {
  return `${COLORS.yellow}${s}${COLORS.reset}`;
}

export function blue(s: string): string {
  return `${COLORS.blue}${s}${COLORS.reset}`;
}

export function cyan(s: string): string {
  return `${COLORS.cyan}${s}${COLORS.reset}`;
}

export function magenta(s: string): string {
  return `${COLORS.magenta}${s}${COLORS.reset}`;
}

export function gray(s: string): string {
  return `${COLORS.gray}${s}${COLORS.reset}`;
}

export function stateColor(state: string): string {
  switch (state.toUpperCase()) {
    case "OPEN":
      return green(state);
    case "CLOSED":
      return red(state);
    case "MERGED":
      return magenta(state);
    case "DRAFT":
      return gray(state);
    default:
      return state;
  }
}

export function checkColor(status: string): string {
  switch (status.toUpperCase()) {
    case "SUCCESS":
    case "PASS":
    case "COMPLETED":
      return green(status);
    case "FAILURE":
    case "FAIL":
    case "ERROR":
      return red(status);
    case "PENDING":
    case "IN_PROGRESS":
    case "QUEUED":
      return yellow(status);
    default:
      return status;
  }
}

export function table(rows: string[][], padding = 2): string {
  if (rows.length === 0) return "";
  const colWidths: number[] = [];
  for (const row of rows) {
    for (let i = 0; i < row.length; i++) {
      const stripped = stripAnsi(row[i]);
      colWidths[i] = Math.max(colWidths[i] || 0, stripped.length);
    }
  }
  return rows
    .map((row) =>
      row
        .map((cell, i) => {
          const stripped = stripAnsi(cell);
          const pad = colWidths[i] - stripped.length + padding;
          return cell + " ".repeat(Math.max(pad, 0));
        })
        .join("")
        .trimEnd()
    )
    .join("\n");
}

function stripAnsi(s: string): string {
  return s.replace(/\x1b\[[0-9;]*m/g, "");
}

export function heading(s: string): string {
  return `\n${bold(s)}\n${"─".repeat(stripAnsi(s).length)}`;
}
