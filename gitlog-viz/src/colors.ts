import chalk from 'chalk';

export const c = {
  hash: chalk.yellow,
  author: chalk.cyan.bold,
  date: chalk.green,
  subject: chalk.white,
  ref: chalk.red.bold,
  branch: chalk.magenta.bold,
  tag: chalk.yellow.bold,
  graph: chalk.blue,
  added: chalk.green,
  deleted: chalk.red,
  header: chalk.bold.underline,
  dim: chalk.gray,
  bar: chalk.blue,
  barHigh: chalk.red,
  barMed: chalk.yellow,
  barLow: chalk.green,
  highlight: chalk.bgYellow.black,
  success: chalk.green.bold,
  error: chalk.red.bold,
  info: chalk.cyan,
};

export function heatColor(value: number, max: number): string {
  if (max === 0) return chalk.gray('\u2591');
  const ratio = value / max;
  if (ratio === 0) return chalk.gray('\u2591');
  if (ratio < 0.25) return chalk.green('\u2592');
  if (ratio < 0.5) return chalk.yellow('\u2593');
  if (ratio < 0.75) return chalk.rgb(255, 165, 0)('\u2593');
  return chalk.red('\u2588');
}

export function barChart(value: number, max: number, width: number = 40): string {
  if (max === 0) return '';
  const filled = Math.round((value / max) * width);
  const ratio = value / max;
  let color: chalk.Chalk;
  if (ratio < 0.33) color = chalk.green;
  else if (ratio < 0.66) color = chalk.yellow;
  else color = chalk.red;
  return color('\u2588'.repeat(filled)) + chalk.gray('\u2591'.repeat(width - filled));
}

export function sparkline(values: number[]): string {
  const sparks = ['\u2581', '\u2582', '\u2583', '\u2584', '\u2585', '\u2586', '\u2587', '\u2588'];
  const max = Math.max(...values, 1);
  return values.map(v => {
    const idx = Math.min(Math.round((v / max) * 7), 7);
    return chalk.cyan(sparks[idx]);
  }).join('');
}
