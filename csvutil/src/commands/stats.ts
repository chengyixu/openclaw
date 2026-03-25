import chalk from 'chalk';
import Table from 'cli-table3';
import { readInput, isNumeric, toNumber } from '../parser';

export async function statsCommand(file: string | undefined): Promise<void> {
  const data = await readInput(file);

  if (data.rows.length === 0) {
    console.log('No data.');
    return;
  }

  const table = new Table({
    head: [
      chalk.cyan.bold('Column'),
      chalk.cyan.bold('Type'),
      chalk.cyan.bold('Count'),
      chalk.cyan.bold('Unique'),
      chalk.cyan.bold('Missing'),
      chalk.cyan.bold('Min'),
      chalk.cyan.bold('Max'),
      chalk.cyan.bold('Avg'),
      chalk.cyan.bold('Sum'),
    ],
    style: { head: [], border: ['grey'] },
  });

  for (const col of data.headers) {
    const values = data.rows.map((r) => r[col] ?? '');
    const nonEmpty = values.filter((v) => v.trim() !== '');
    const numericValues = nonEmpty.filter(isNumeric).map(toNumber);
    const uniqueCount = new Set(values).size;
    const missingCount = values.length - nonEmpty.length;

    const isNumCol = numericValues.length > nonEmpty.length * 0.5; // >50% numeric

    let type = 'string';
    let min = '-';
    let max = '-';
    let avg = '-';
    let sum = '-';

    if (isNumCol && numericValues.length > 0) {
      type = 'number';
      const sorted = [...numericValues].sort((a, b) => a - b);
      min = String(sorted[0]);
      max = String(sorted[sorted.length - 1]);
      const s = numericValues.reduce((a, b) => a + b, 0);
      avg = (s / numericValues.length).toFixed(2);
      sum = String(Math.round(s * 100) / 100);
    } else if (nonEmpty.length > 0) {
      const sorted = [...nonEmpty].sort();
      min = sorted[0];
      max = sorted[sorted.length - 1];
    }

    table.push([
      chalk.white.bold(col),
      type === 'number' ? chalk.yellow(type) : chalk.green(type),
      String(nonEmpty.length),
      String(uniqueCount),
      String(missingCount),
      min,
      max,
      avg,
      sum,
    ]);
  }

  console.log(chalk.bold(`\nStats for ${data.rows.length} rows, ${data.headers.length} columns:\n`));
  console.log(table.toString());
}
