import chalk from 'chalk';
import { CheckResult } from './checker';

export type OutputFormat = 'text' | 'json';

export function formatResult(result: CheckResult, format: OutputFormat): string {
  if (format === 'json') {
    return formatJson(result);
  }
  return formatText(result);
}

function formatJson(result: CheckResult): string {
  return JSON.stringify(
    {
      envFile: result.envFile,
      templateFile: result.templateFile,
      isValid: result.isValid,
      summary: {
        totalEnvVars: result.totalEnvVars,
        totalTemplateVars: result.totalTemplateVars,
        missingCount: result.missing.length,
        extraCount: result.extra.length,
        emptyCount: result.empty.length,
        defaultsCount: result.withDefaults.length,
      },
      missing: result.missing,
      extra: result.extra,
      empty: result.empty.map((e) => e.key),
      withDefaults: result.withDefaults.map((e) => ({
        key: e.key,
        value: e.value,
      })),
    },
    null,
    2
  );
}

function formatText(result: CheckResult): string {
  const lines: string[] = [];

  lines.push('');
  lines.push(chalk.bold.underline('envcheck — Environment Variable Validation'));
  lines.push('');
  lines.push(`  Env file:      ${chalk.cyan(result.envFile)}`);
  lines.push(`  Template file: ${chalk.cyan(result.templateFile)}`);
  lines.push('');

  // Summary line
  const summaryParts: string[] = [];
  summaryParts.push(`${result.totalEnvVars} env vars`);
  summaryParts.push(`${result.totalTemplateVars} template vars`);
  lines.push(`  ${chalk.gray(summaryParts.join(' | '))}`);
  lines.push('');

  // Missing vars
  if (result.missing.length > 0) {
    lines.push(chalk.red.bold(`  ✗ Missing variables (${result.missing.length}):`));
    for (const key of result.missing) {
      lines.push(chalk.red(`    - ${key}`));
    }
    lines.push('');
  }

  // Extra vars
  if (result.extra.length > 0) {
    lines.push(chalk.yellow.bold(`  ⚠ Extra variables (${result.extra.length}):`));
    for (const key of result.extra) {
      lines.push(chalk.yellow(`    - ${key}`));
    }
    lines.push('');
  }

  // Empty vars
  if (result.empty.length > 0) {
    lines.push(chalk.yellow.bold(`  ⚠ Empty variables (${result.empty.length}):`));
    for (const entry of result.empty) {
      lines.push(chalk.yellow(`    - ${entry.key} (line ${entry.line})`));
    }
    lines.push('');
  }

  // Vars with defaults in template
  if (result.withDefaults.length > 0) {
    lines.push(chalk.blue.bold(`  ℹ Template defaults (${result.withDefaults.length}):`));
    for (const entry of result.withDefaults) {
      lines.push(chalk.blue(`    - ${entry.key} = ${entry.value}`));
    }
    lines.push('');
  }

  // Final status
  if (result.isValid && result.empty.length === 0 && result.extra.length === 0) {
    lines.push(chalk.green.bold('  ✓ All checks passed!'));
  } else if (result.isValid) {
    lines.push(chalk.green.bold('  ✓ No missing variables.'));
    if (result.empty.length > 0) {
      lines.push(chalk.yellow(`    (${result.empty.length} empty variable(s) found)`));
    }
    if (result.extra.length > 0) {
      lines.push(chalk.yellow(`    (${result.extra.length} extra variable(s) not in template)`));
    }
  } else {
    lines.push(
      chalk.red.bold(`  ✗ Validation failed: ${result.missing.length} missing variable(s).`)
    );
  }

  lines.push('');
  return lines.join('\n');
}
