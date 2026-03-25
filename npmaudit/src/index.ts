#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import * as fs from 'fs';
import * as path from 'path';
import { runNpmAudit, parseVulns, filterByIgnoreList, getSummary } from './audit';
import {
  displayAuditTable,
  displayFixSuggestions,
  displayHistory,
  displayDiff,
} from './display';
import { generateMarkdownReport } from './report';
import {
  addIgnore,
  removeIgnore,
  getIgnoreList,
  addHistory,
  getHistory,
} from './store';
import { Severity, ParsedVuln, HistoryEntry } from './types';

const pkg = { version: '1.0.0' };

const program = new Command();

program
  .name('npmaudit')
  .description('Enhanced npm audit with actionable output')
  .version(pkg.version)
  .option('--json', 'Output results as JSON')
  .option('--ci', 'CI mode — minimal output')
  .option('--fail-on <severity>', 'Exit 1 if vulns at or above this severity (info|low|moderate|high|critical)')
  .option('--ignore <ids...>', 'Ignore specific CVEs, advisory URLs, or package names')
  .action(async (opts) => {
    try {
      const result = runNpmAudit();
      const ignoreIds = opts.ignore || [];
      let vulns = parseVulns(result, ignoreIds);
      vulns = filterByIgnoreList(vulns);

      // Save to history
      const summary = getSummary(vulns);
      const historyEntry: HistoryEntry = {
        timestamp: new Date().toISOString(),
        cwd: process.cwd(),
        summary,
        total: vulns.length,
        vulns,
      };
      addHistory(historyEntry);

      if (opts.json) {
        console.log(JSON.stringify({ summary, total: vulns.length, vulnerabilities: vulns }, null, 2));
      } else if (opts.ci) {
        // CI mode: compact output
        const total = vulns.length;
        if (total === 0) {
          console.log(chalk.green('PASS: No vulnerabilities found'));
        } else {
          const parts: string[] = [];
          for (const sev of ['critical', 'high', 'moderate', 'low', 'info'] as Severity[]) {
            if (summary[sev] > 0) parts.push(`${summary[sev]} ${sev}`);
          }
          console.log(`AUDIT: ${total} vulnerabilities (${parts.join(', ')})`);
        }
      } else {
        console.log(chalk.bold.cyan('\n  npmaudit — Enhanced Security Audit\n'));
        displayAuditTable(vulns);
      }

      // Handle --fail-on
      if (opts.failOn) {
        const failSev = opts.failOn as Severity;
        const ranks: Record<Severity, number> = { info: 0, low: 1, moderate: 2, high: 3, critical: 4 };
        const threshold = ranks[failSev];
        if (threshold === undefined) {
          console.error(chalk.red(`Invalid severity: ${failSev}. Use: info, low, moderate, high, critical`));
          process.exit(2);
        }
        const failing = vulns.filter((v) => ranks[v.severity] >= threshold);
        if (failing.length > 0) {
          if (!opts.ci && !opts.json) {
            console.log(
              chalk.red.bold(`  FAIL: ${failing.length} vulnerabilities at ${failSev} or above\n`)
            );
          }
          process.exit(1);
        }
      }
    } catch (err: any) {
      console.error(chalk.red(`Error: ${err.message}`));
      process.exit(2);
    }
  });

program
  .command('fix')
  .description('Show exact commands to fix each vulnerability')
  .option('--json', 'Output as JSON')
  .action((opts) => {
    try {
      const result = runNpmAudit();
      let vulns = parseVulns(result);
      vulns = filterByIgnoreList(vulns);

      if (opts.json) {
        const fixable = vulns.filter((v) => v.fixAvailable);
        const commands = [...new Set(fixable.map((v) => v.fixCommand).filter(Boolean))];
        console.log(JSON.stringify({ fixable: fixable.length, unfixable: vulns.length - fixable.length, commands }, null, 2));
      } else {
        console.log(chalk.bold.cyan('\n  npmaudit fix — Fix Suggestions\n'));
        displayFixSuggestions(vulns);
      }
    } catch (err: any) {
      console.error(chalk.red(`Error: ${err.message}`));
      process.exit(2);
    }
  });

program
  .command('report')
  .description('Generate a markdown security report')
  .option('-o, --output <file>', 'Output file (default: audit-report.md)')
  .option('--json', 'Output as JSON instead of markdown')
  .action((opts) => {
    try {
      const result = runNpmAudit();
      let vulns = parseVulns(result);
      vulns = filterByIgnoreList(vulns);
      const cwd = process.cwd();

      if (opts.json) {
        const summary = getSummary(vulns);
        console.log(
          JSON.stringify({ date: new Date().toISOString(), cwd, summary, total: vulns.length, vulnerabilities: vulns }, null, 2)
        );
      } else {
        const md = generateMarkdownReport(vulns, cwd);
        const outFile = opts.output || 'audit-report.md';
        fs.writeFileSync(outFile, md, 'utf-8');
        console.log(chalk.green.bold(`\n  Report written to ${path.resolve(outFile)}\n`));
      }
    } catch (err: any) {
      console.error(chalk.red(`Error: ${err.message}`));
      process.exit(2);
    }
  });

program
  .command('diff')
  .description('Show what changed since the last audit')
  .option('--json', 'Output as JSON')
  .action((opts) => {
    try {
      const result = runNpmAudit();
      let vulns = parseVulns(result);
      vulns = filterByIgnoreList(vulns);

      const history = getHistory();
      // Find last entry for this directory
      const cwd = process.cwd();
      const previous = [...history].reverse().find((h) => h.cwd === cwd) || null;

      if (opts.json) {
        const prevPkgs = previous ? new Set(previous.vulns.map((v) => `${v.package}:${v.title}`)) : new Set<string>();
        const currPkgs = new Set(vulns.map((v) => `${v.package}:${v.title}`));
        const added = vulns.filter((v) => !prevPkgs.has(`${v.package}:${v.title}`));
        const removed = previous
          ? previous.vulns.filter((v) => !currPkgs.has(`${v.package}:${v.title}`))
          : [];
        console.log(
          JSON.stringify(
            {
              previousDate: previous?.timestamp || null,
              added: added.length,
              removed: removed.length,
              addedVulns: added,
              removedVulns: removed,
            },
            null,
            2
          )
        );
      } else {
        console.log(chalk.bold.cyan('\n  npmaudit diff — Changes Since Last Audit\n'));
        displayDiff(vulns, previous);
      }

      // Save current to history
      const summary = getSummary(vulns);
      addHistory({
        timestamp: new Date().toISOString(),
        cwd,
        summary,
        total: vulns.length,
        vulns,
      });
    } catch (err: any) {
      console.error(chalk.red(`Error: ${err.message}`));
      process.exit(2);
    }
  });

program
  .command('history')
  .description('Show audit history over time')
  .option('--json', 'Output as JSON')
  .action((opts) => {
    const history = getHistory();
    if (opts.json) {
      console.log(JSON.stringify(history, null, 2));
    } else {
      console.log(chalk.bold.cyan('\n  npmaudit history — Vulnerability Tracking\n'));
      displayHistory(history);
    }
  });

program
  .command('ignore')
  .description('Manage the ignore list')
  .argument('<action>', 'add, remove, or list')
  .argument('[id]', 'CVE ID, advisory URL, or package name')
  .option('-r, --reason <reason>', 'Reason for ignoring', 'false positive')
  .option('--json', 'Output as JSON')
  .action((action: string, id: string | undefined, opts) => {
    switch (action) {
      case 'add':
        if (!id) {
          console.error(chalk.red('Please provide a CVE ID, advisory URL, or package name to ignore.'));
          process.exit(1);
        }
        addIgnore(id, opts.reason);
        if (opts.json) {
          console.log(JSON.stringify({ action: 'added', id, reason: opts.reason }));
        } else {
          console.log(chalk.green(`  Added ${chalk.bold(id)} to ignore list (reason: ${opts.reason})`));
        }
        break;

      case 'remove':
        if (!id) {
          console.error(chalk.red('Please provide the ID to remove from the ignore list.'));
          process.exit(1);
        }
        const removed = removeIgnore(id);
        if (opts.json) {
          console.log(JSON.stringify({ action: 'removed', id, success: removed }));
        } else if (removed) {
          console.log(chalk.green(`  Removed ${chalk.bold(id)} from ignore list`));
        } else {
          console.log(chalk.yellow(`  ${id} was not in the ignore list`));
        }
        break;

      case 'list':
        const list = getIgnoreList();
        if (opts.json) {
          console.log(JSON.stringify(list, null, 2));
        } else if (list.length === 0) {
          console.log(chalk.dim('  Ignore list is empty'));
        } else {
          console.log(chalk.bold.underline('\n  Ignore List:\n'));
          for (const entry of list) {
            console.log(
              `  ${chalk.cyan(entry.id)} — ${chalk.dim(entry.reason)} (added ${new Date(entry.addedAt).toLocaleDateString()})`
            );
          }
          console.log();
        }
        break;

      default:
        console.error(chalk.red(`Unknown action: ${action}. Use: add, remove, list`));
        process.exit(1);
    }
  });

program.parse(process.argv);
