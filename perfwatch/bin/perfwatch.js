#!/usr/bin/env node

import { program } from 'commander';
import chalk from 'chalk';
import { runAudit } from '../lib/audit.js';
import { saveResult, loadHistory, calculateTrend } from '../lib/history.js';
import { printReport } from '../lib/report.js';

program
  .name('perfwatch')
  .description('Monitor web performance from your terminal')
  .version('1.0.0');

program
  .command('audit <url>')
  .description('Run a Lighthouse performance audit')
  .option('-m, --mobile', 'Simulate mobile device', false)
  .option('--no-throttle', 'Disable network/CPU throttling')
  .option('--threshold <score>', 'Minimum acceptable score (exit 1 if below)', parseInt)
  .option('--json', 'Output raw JSON instead of formatted report')
  .action(async (url, options) => {
    if (!url.startsWith('http')) {
      url = `https://${url}`;
    }

    console.log(chalk.gray(`  Running Lighthouse audit on ${url}...`));

    try {
      const result = await runAudit(url, options);
      const history = await saveResult(result);
      const trend = calculateTrend(history);

      if (options.json) {
        console.log(JSON.stringify({ ...result, trend }, null, 2));
      } else {
        printReport(result, trend);
      }

      if (options.threshold && result.score < options.threshold) {
        console.log(chalk.red(`  Score ${result.score} is below threshold ${options.threshold}`));
        process.exit(1);
      }
    } catch (error) {
      console.error(chalk.red(`  Audit failed: ${error.message}`));
      process.exit(1);
    }
  });

program
  .command('history <domain>')
  .description('Show audit history for a domain')
  .option('-n, --last <count>', 'Number of recent results', parseInt, 10)
  .action(async (domain, options) => {
    const history = await loadHistory();
    const results = history[domain];

    if (!results || results.length === 0) {
      console.log(chalk.yellow(`  No history found for ${domain}`));
      return;
    }

    const recent = results.slice(-options.last);
    console.log(chalk.bold(`\n  Performance History: ${domain}`));
    console.log(chalk.gray(`  Last ${recent.length} audits\n`));

    for (const r of recent) {
      const color = r.score >= 90 ? chalk.green : r.score >= 50 ? chalk.yellow : chalk.red;
      const date = new Date(r.timestamp).toLocaleDateString();
      console.log(`  ${chalk.gray(date)}  ${color(r.score.toString().padStart(3))}/100  LCP: ${Math.round(r.metrics.lcp)}ms  CLS: ${r.metrics.cls?.toFixed(3) || 'N/A'}`);
    }

    const trend = calculateTrend(results);
    if (trend) {
      console.log(`\n  Trend: ${trend.direction} (${trend.delta > 0 ? '+' : ''}${trend.delta} points)`);
    }
    console.log();
  });

program
  .command('compare <url1> <url2>')
  .description('Compare performance of two URLs')
  .option('-m, --mobile', 'Simulate mobile device', false)
  .action(async (url1, url2, options) => {
    console.log(chalk.gray('  Running audits on both URLs...'));

    const normalize = (u) => u.startsWith('http') ? u : `https://${u}`;

    const [result1, result2] = await Promise.all([
      runAudit(normalize(url1), options),
      runAudit(normalize(url2), options),
    ]);

    console.log(chalk.bold('\n  Performance Comparison\n'));

    const color1 = result1.score >= 90 ? chalk.green : result1.score >= 50 ? chalk.yellow : chalk.red;
    const color2 = result2.score >= 90 ? chalk.green : result2.score >= 50 ? chalk.yellow : chalk.red;

    console.log(`  ${chalk.cyan(url1)}: ${color1(result1.score + '/100')}`);
    console.log(`  ${chalk.cyan(url2)}: ${color2(result2.score + '/100')}`);
    console.log();

    const metrics = ['fcp', 'lcp', 'cls', 'tbt', 'si', 'ttfb'];
    const names = {
      fcp: 'First Contentful Paint',
      lcp: 'Largest Contentful Paint',
      cls: 'Cumulative Layout Shift',
      tbt: 'Total Blocking Time',
      si: 'Speed Index',
      ttfb: 'Time to First Byte',
    };

    for (const m of metrics) {
      const v1 = result1.metrics[m];
      const v2 = result2.metrics[m];
      if (v1 === undefined || v2 === undefined) continue;

      const format = m === 'cls' ? (v) => v.toFixed(3) : (v) => `${Math.round(v)}ms`;
      const winner = v1 < v2 ? url1 : v2 < v1 ? url2 : 'tie';
      const diff = Math.abs(v1 - v2);

      console.log(`  ${names[m]}: ${format(v1)} vs ${format(v2)} ${winner !== 'tie' ? chalk.green(`(winner: ${winner.replace(/https?:\/\//, '')})`) : chalk.gray('(tie)')}`);
    }
    console.log();
  });

program.parse();
