import * as path from "path";
import { LintResult } from "./types";

const COLORS = {
  reset: "\x1b[0m",
  red: "\x1b[31m",
  yellow: "\x1b[33m",
  green: "\x1b[32m",
  cyan: "\x1b[36m",
  dim: "\x1b[2m",
  bold: "\x1b[1m",
  white: "\x1b[37m",
};

export function formatResults(
  results: LintResult[],
  json: boolean
): string {
  if (json) {
    return JSON.stringify(results, null, 2);
  }

  const lines: string[] = [];
  let totalErrors = 0;
  let totalWarnings = 0;

  for (const result of results) {
    if (result.issues.length === 0 && result.fixed === undefined) continue;

    const relativePath = path.relative(process.cwd(), result.file);
    lines.push("");
    lines.push(`${COLORS.bold}${COLORS.cyan}${relativePath}${COLORS.reset}`);

    if (result.fixed !== undefined && result.fixed > 0) {
      lines.push(
        `  ${COLORS.green}Fixed ${result.fixed} issue(s)${COLORS.reset}`
      );
    }

    for (const issue of result.issues) {
      const severity =
        issue.severity === "error"
          ? `${COLORS.red}error${COLORS.reset}`
          : `${COLORS.yellow}warning${COLORS.reset}`;

      const location = `${COLORS.dim}${issue.line}:${issue.column}${COLORS.reset}`;
      const rule = `${COLORS.dim}${issue.rule}${COLORS.reset}`;

      lines.push(`  ${location}  ${severity}  ${issue.message}  ${rule}`);

      if (issue.severity === "error") totalErrors++;
      else totalWarnings++;
    }
  }

  if (totalErrors > 0 || totalWarnings > 0) {
    lines.push("");
    const parts: string[] = [];
    if (totalErrors > 0) {
      parts.push(`${COLORS.red}${totalErrors} error(s)${COLORS.reset}`);
    }
    if (totalWarnings > 0) {
      parts.push(
        `${COLORS.yellow}${totalWarnings} warning(s)${COLORS.reset}`
      );
    }
    lines.push(`  ${parts.join(", ")} found`);
  } else if (results.length > 0) {
    lines.push("");
    lines.push(`  ${COLORS.green}All files passed!${COLORS.reset}`);
  }

  lines.push("");
  return lines.join("\n");
}

export function formatScore(
  file: string,
  score: number,
  json: boolean
): string {
  if (json) {
    return JSON.stringify({ file, score }, null, 2);
  }

  const relativePath = path.relative(process.cwd(), file);
  let color: string;

  if (score >= 90) color = COLORS.green;
  else if (score >= 70) color = COLORS.yellow;
  else color = COLORS.red;

  const bar = generateBar(score);

  return `\n${COLORS.bold}${COLORS.cyan}${relativePath}${COLORS.reset}\n  Score: ${color}${score}/100${COLORS.reset}  ${bar}\n`;
}

function generateBar(score: number): string {
  const width = 20;
  const filled = Math.round((score / 100) * width);
  const empty = width - filled;

  let color: string;
  if (score >= 90) color = COLORS.green;
  else if (score >= 70) color = COLORS.yellow;
  else color = COLORS.red;

  return `${color}${"█".repeat(filled)}${COLORS.dim}${"░".repeat(empty)}${COLORS.reset}`;
}
