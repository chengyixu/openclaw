import chalk from 'chalk';
import { TestResult } from './types';

export function formatResults(results: TestResult[], verbose: boolean): string {
  const lines: string[] = [];
  let passed = 0;
  let failed = 0;
  let skipped = 0;

  for (const r of results) {
    if (r.skipped) {
      skipped++;
      lines.push(chalk.yellow(`  - ${r.name} (skipped)`));
      continue;
    }

    if (r.passed) {
      passed++;
      lines.push(chalk.green(`  \u2713 ${r.name}`) + chalk.gray(` (${r.duration}ms)`));
    } else {
      failed++;
      lines.push(chalk.red(`  \u2717 ${r.name}`) + chalk.gray(` (${r.duration}ms)`));
      if (r.error) {
        for (const line of r.error.split('\n')) {
          lines.push(chalk.red(`    ${line}`));
        }
      }
      if (verbose) {
        if (r.stdout) {
          lines.push(chalk.gray('    stdout:'));
          for (const line of r.stdout.split('\n').slice(0, 10)) {
            lines.push(chalk.gray(`      ${line}`));
          }
        }
        if (r.stderr) {
          lines.push(chalk.gray('    stderr:'));
          for (const line of r.stderr.split('\n').slice(0, 10)) {
            lines.push(chalk.gray(`      ${line}`));
          }
        }
      }
    }
  }

  lines.push('');
  const summary: string[] = [];
  if (passed > 0) summary.push(chalk.green(`${passed} passed`));
  if (failed > 0) summary.push(chalk.red(`${failed} failed`));
  if (skipped > 0) summary.push(chalk.yellow(`${skipped} skipped`));
  lines.push(`  ${summary.join(', ')} (${results.length} total)`);

  return lines.join('\n');
}

export function formatTap(results: TestResult[]): string {
  const lines: string[] = [];
  lines.push(`TAP version 13`);
  lines.push(`1..${results.length}`);

  results.forEach((r, i) => {
    const num = i + 1;
    if (r.skipped) {
      lines.push(`ok ${num} - ${r.name} # SKIP`);
    } else if (r.passed) {
      lines.push(`ok ${num} - ${r.name}`);
    } else {
      lines.push(`not ok ${num} - ${r.name}`);
      if (r.error) {
        lines.push('  ---');
        lines.push(`  message: |`);
        for (const line of r.error.split('\n')) {
          lines.push(`    ${line}`);
        }
        lines.push('  ...');
      }
    }
  });

  const passed = results.filter((r) => r.passed && !r.skipped).length;
  const failed = results.filter((r) => !r.passed && !r.skipped).length;
  const skipped = results.filter((r) => r.skipped).length;

  lines.push(`# tests ${results.length}`);
  lines.push(`# pass ${passed}`);
  if (failed > 0) lines.push(`# fail ${failed}`);
  if (skipped > 0) lines.push(`# skip ${skipped}`);

  return lines.join('\n');
}
