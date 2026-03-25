import chalk from 'chalk';
import Table from 'cli-table3';

const THRESHOLDS = {
  fcp: { good: 1800, poor: 3000 },
  lcp: { good: 2500, poor: 4000 },
  cls: { good: 0.1, poor: 0.25 },
  tbt: { good: 200, poor: 600 },
  si: { good: 3400, poor: 5800 },
  ttfb: { good: 800, poor: 1800 },
};

const METRIC_NAMES = {
  fcp: 'First Contentful Paint',
  lcp: 'Largest Contentful Paint',
  cls: 'Cumulative Layout Shift',
  tbt: 'Total Blocking Time',
  si: 'Speed Index',
  ttfb: 'Time to First Byte',
};

function scoreColor(score) {
  if (score >= 90) return chalk.green;
  if (score >= 50) return chalk.yellow;
  return chalk.red;
}

function formatMetric(name, value) {
  if (value === undefined) return chalk.gray('N/A');
  return name === 'cls' ? value.toFixed(3) : `${Math.round(value)}ms`;
}

function metricStatus(name, value) {
  const t = THRESHOLDS[name];
  if (!t || value === undefined) return chalk.gray('N/A');

  const formatted = formatMetric(name, value);
  if (value <= t.good) return chalk.green(formatted);
  if (value <= t.poor) return chalk.yellow(formatted);
  return chalk.red(formatted);
}

function getRating(name, value) {
  const t = THRESHOLDS[name];
  if (!t || value === undefined) return chalk.gray('N/A');
  if (value <= t.good) return chalk.green('Good');
  if (value <= t.poor) return chalk.yellow('Needs Work');
  return chalk.red('Poor');
}

export function printReport(result, trend) {
  const color = scoreColor(result.score);

  console.log();
  console.log(chalk.bold(`  Performance Report: ${result.url}`));
  console.log(chalk.gray(`  ${result.timestamp}`));
  console.log();
  console.log(`  Overall Score: ${color.bold(result.score + '/100')}`);

  if (trend) {
    const arrow = trend.direction === 'improving' ? '↑' : trend.direction === 'declining' ? '↓' : '→';
    const trendColor = trend.direction === 'improving' ? chalk.green : trend.direction === 'declining' ? chalk.red : chalk.gray;
    console.log(`  Trend: ${trendColor(`${arrow} ${trend.direction} (${trend.delta > 0 ? '+' : ''}${trend.delta})`)}`);
  }

  console.log();

  const table = new Table({
    head: ['Metric', 'Value', 'Rating'],
    style: { head: ['cyan'] }
  });

  for (const [key, label] of Object.entries(METRIC_NAMES)) {
    const value = result.metrics[key];
    table.push([label, metricStatus(key, value), getRating(key, value)]);
  }

  console.log(table.toString());
  console.log();
}
