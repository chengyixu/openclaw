import { HealthReport, CheckResult } from './types';
import { colors, colorize, gradeColor, statusIcon } from './utils';

export function formatReport(report: HealthReport, verbose: boolean): string {
  const lines: string[] = [];
  const isTTY = process.stdout.isTTY;

  // Header
  lines.push('');
  if (isTTY) {
    lines.push(colorize('  ncheck — Node.js Project Health Check', colors.bold, colors.cyan));
  } else {
    lines.push('  ncheck — Node.js Project Health Check');
  }
  lines.push('');

  // Project info
  const nameLabel = isTTY ? colorize('Project:', colors.bold) : 'Project:';
  const pathLabel = isTTY ? colorize('Path:', colors.bold) : 'Path:';
  lines.push(`  ${nameLabel}  ${report.projectName}`);
  lines.push(`  ${pathLabel}     ${report.projectPath}`);
  lines.push('');

  // Separator
  const separator = isTTY
    ? colorize('  ' + '─'.repeat(60), colors.dim)
    : '  ' + '-'.repeat(60);
  lines.push(separator);
  lines.push('');

  // Group checks by category
  const categories = new Map<string, CheckResult[]>();
  for (const check of report.checks) {
    const cat = check.category;
    if (!categories.has(cat)) categories.set(cat, []);
    categories.get(cat)!.push(check);
  }

  for (const [category, checks] of categories) {
    const catLabel = isTTY ? colorize(`  ${category}`, colors.bold, colors.white) : `  ${category}`;
    lines.push(catLabel);
    lines.push('');

    for (const check of checks) {
      const icon = statusIcon(check.status);
      const nameStr = isTTY ? colorize(check.name, colors.bold) : check.name;
      lines.push(`    ${icon}  ${nameStr}`);
      lines.push(`           ${check.message}`);

      if (verbose && check.details && check.details.length > 0) {
        for (const detail of check.details) {
          const detailStr = isTTY ? colorize(`           · ${detail}`, colors.dim) : `           · ${detail}`;
          lines.push(detailStr);
        }
      }

      if (check.fixes && check.fixes.length > 0 && (check.status === 'fail' || check.status === 'warn')) {
        for (const fix of check.fixes) {
          const fixStr = isTTY
            ? `           ${colorize('Fix:', colors.yellow)} ${fix}`
            : `           Fix: ${fix}`;
          lines.push(fixStr);
        }
      }

      lines.push('');
    }
  }

  // Score summary
  lines.push(separator);
  lines.push('');

  const gradeStr = isTTY
    ? colorize(` ${report.grade} `, colors.bold, gradeColor(report.grade))
    : `[${report.grade}]`;

  const scoreStr = isTTY
    ? colorize(`${report.totalScore}/100`, colors.bold)
    : `${report.totalScore}/100`;

  lines.push(`  Health Score: ${scoreStr}  Grade: ${gradeStr}`);
  lines.push(`  ${report.summary}`);
  lines.push('');

  // Overall recommendation
  if (report.grade === 'A') {
    const msg = isTTY ? colorize('  Excellent project health!', colors.green, colors.bold) : '  Excellent project health!';
    lines.push(msg);
  } else if (report.grade === 'B') {
    const msg = isTTY ? colorize('  Good project health — minor improvements possible.', colors.cyan) : '  Good project health — minor improvements possible.';
    lines.push(msg);
  } else if (report.grade === 'C') {
    const msg = isTTY ? colorize('  Fair project health — several issues to address.', colors.yellow) : '  Fair project health — several issues to address.';
    lines.push(msg);
  } else if (report.grade === 'D') {
    const msg = isTTY ? colorize('  Poor project health — significant issues found.', colors.magenta) : '  Poor project health — significant issues found.';
    lines.push(msg);
  } else {
    const msg = isTTY ? colorize('  Critical project health issues — immediate attention required.', colors.red, colors.bold) : '  Critical project health issues — immediate attention required.';
    lines.push(msg);
  }

  lines.push('');

  return lines.join('\n');
}
