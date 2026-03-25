import chalk from 'chalk';
import Table from 'cli-table3';
import { ParsedVuln, Severity, HistoryEntry } from './types';
import { colorSeverity, severityColor, severityRank } from './colors';
import { getSummary } from './audit';

export function displayAuditTable(vulns: ParsedVuln[]): void {
  if (vulns.length === 0) {
    console.log(chalk.green.bold('\n  No vulnerabilities found! Your project is clean.\n'));
    return;
  }

  // Sort by severity (critical first)
  const sorted = [...vulns].sort(
    (a, b) => severityRank(b.severity) - severityRank(a.severity)
  );

  const table = new Table({
    head: [
      chalk.bold('Severity'),
      chalk.bold('Package'),
      chalk.bold('Title'),
      chalk.bold('CVSS'),
      chalk.bold('Fix?'),
    ],
    colWidths: [14, 22, 40, 8, 8],
    wordWrap: true,
    style: { head: [], border: ['gray'] },
  });

  for (const v of sorted) {
    table.push([
      colorSeverity(v.severity),
      chalk.white.bold(v.package),
      v.title.substring(0, 60),
      v.cvssScore > 0 ? String(v.cvssScore) : '-',
      v.fixAvailable ? chalk.green('Yes') : chalk.red('No'),
    ]);
  }

  console.log(table.toString());

  // Summary bar
  const summary = getSummary(vulns);
  const parts: string[] = [];
  for (const sev of ['critical', 'high', 'moderate', 'low', 'info'] as Severity[]) {
    if (summary[sev] > 0) {
      parts.push(severityColor[sev](`${summary[sev]} ${sev}`));
    }
  }
  console.log(`\n  ${chalk.bold('Total:')} ${vulns.length} vulnerabilities (${parts.join(', ')})\n`);
}

export function displayFixSuggestions(vulns: ParsedVuln[]): void {
  const fixable = vulns.filter((v) => v.fixAvailable && v.fixCommand);
  const unfixable = vulns.filter((v) => !v.fixAvailable);

  if (fixable.length === 0 && unfixable.length === 0) {
    console.log(chalk.green.bold('\n  No vulnerabilities to fix!\n'));
    return;
  }

  // Deduplicate fix commands
  const commands = new Map<string, string[]>();
  for (const v of fixable) {
    if (!commands.has(v.fixCommand)) {
      commands.set(v.fixCommand, []);
    }
    commands.get(v.fixCommand)!.push(`${v.package} (${v.severity})`);
  }

  if (commands.size > 0) {
    console.log(chalk.bold.underline('\n  Fixable vulnerabilities:\n'));
    let i = 1;
    for (const [cmd, pkgs] of commands) {
      const isMajor = fixable.some((v) => v.fixCommand === cmd && v.fixIsMajor);
      console.log(
        `  ${chalk.cyan(`${i}.`)} ${chalk.yellow(cmd)}` +
          (isMajor ? chalk.red(' (BREAKING CHANGE)') : '')
      );
      console.log(`     Fixes: ${pkgs.join(', ')}`);
      i++;
    }

    console.log(chalk.dim(`\n  Run all safe fixes: ${chalk.white('npm audit fix')}`));
    console.log(
      chalk.dim(`  Force all fixes:    ${chalk.white('npm audit fix --force')} ${chalk.red('(may break)')}\n`)
    );
  }

  if (unfixable.length > 0) {
    console.log(chalk.bold.underline('  No fix available:\n'));
    for (const v of unfixable) {
      console.log(
        `  ${colorSeverity(v.severity)} ${chalk.white(v.package)} - ${v.title}`
      );
      if (v.url) {
        console.log(`     ${chalk.dim(v.url)}`);
      }
    }
    console.log();
  }
}

export function displayHistory(history: HistoryEntry[]): void {
  if (history.length === 0) {
    console.log(chalk.yellow('\n  No audit history found. Run `npmaudit` first to start tracking.\n'));
    return;
  }

  const table = new Table({
    head: [
      chalk.bold('Date'),
      chalk.bold('Directory'),
      chalk.bold('Critical'),
      chalk.bold('High'),
      chalk.bold('Moderate'),
      chalk.bold('Low'),
      chalk.bold('Total'),
    ],
    style: { head: [], border: ['gray'] },
  });

  const recent = history.slice(-20);
  for (const entry of recent) {
    const date = new Date(entry.timestamp).toLocaleString();
    const dir = entry.cwd.length > 30 ? '...' + entry.cwd.slice(-27) : entry.cwd;
    table.push([
      chalk.dim(date),
      dir,
      entry.summary.critical > 0 ? severityColor.critical(String(entry.summary.critical)) : chalk.dim('0'),
      entry.summary.high > 0 ? severityColor.high(String(entry.summary.high)) : chalk.dim('0'),
      entry.summary.moderate > 0 ? severityColor.moderate(String(entry.summary.moderate)) : chalk.dim('0'),
      entry.summary.low > 0 ? severityColor.low(String(entry.summary.low)) : chalk.dim('0'),
      String(entry.total),
    ]);
  }

  console.log(chalk.bold.underline('\n  Audit History (last 20 entries)\n'));
  console.log(table.toString());
  console.log();
}

export function displayDiff(current: ParsedVuln[], previous: HistoryEntry | null): void {
  if (!previous) {
    console.log(chalk.yellow('\n  No previous audit data found. Run `npmaudit` at least twice to see a diff.\n'));
    return;
  }

  const prevPkgs = new Set(previous.vulns.map((v) => `${v.package}:${v.title}`));
  const currPkgs = new Set(current.map((v) => `${v.package}:${v.title}`));

  const added = current.filter((v) => !prevPkgs.has(`${v.package}:${v.title}`));
  const removed = previous.vulns.filter((v) => !currPkgs.has(`${v.package}:${v.title}`));

  console.log(chalk.bold.underline(`\n  Changes since ${new Date(previous.timestamp).toLocaleString()}\n`));

  if (added.length === 0 && removed.length === 0) {
    console.log(chalk.dim('  No changes detected.\n'));
    return;
  }

  if (added.length > 0) {
    console.log(chalk.red.bold(`  + ${added.length} new vulnerabilities:\n`));
    for (const v of added) {
      console.log(`    ${chalk.red('+')} ${colorSeverity(v.severity)} ${v.package} - ${v.title}`);
    }
    console.log();
  }

  if (removed.length > 0) {
    console.log(chalk.green.bold(`  - ${removed.length} resolved vulnerabilities:\n`));
    for (const v of removed) {
      console.log(`    ${chalk.green('-')} ${colorSeverity(v.severity)} ${v.package} - ${v.title}`);
    }
    console.log();
  }

  const prevTotal = previous.total;
  const currTotal = current.length;
  const delta = currTotal - prevTotal;
  const deltaStr =
    delta > 0
      ? chalk.red(`+${delta}`)
      : delta < 0
        ? chalk.green(`${delta}`)
        : chalk.dim('no change');

  console.log(`  Total: ${prevTotal} -> ${currTotal} (${deltaStr})\n`);
}
