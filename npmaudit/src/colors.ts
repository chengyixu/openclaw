import chalk from 'chalk';
import { Severity } from './types';

export const severityColor: Record<Severity, chalk.Chalk> = {
  info: chalk.blueBright,
  low: chalk.green,
  moderate: chalk.yellow,
  high: chalk.redBright,
  critical: chalk.bgRed.white.bold,
};

export const severityIcon: Record<Severity, string> = {
  info: 'i',
  low: '!',
  moderate: '!!',
  high: '!!!',
  critical: 'CRIT',
};

export function colorSeverity(sev: Severity): string {
  return severityColor[sev](`[${sev.toUpperCase()}]`);
}

export function severityRank(sev: Severity): number {
  const ranks: Record<Severity, number> = {
    info: 0,
    low: 1,
    moderate: 2,
    high: 3,
    critical: 4,
  };
  return ranks[sev];
}
