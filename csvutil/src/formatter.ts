import chalk from 'chalk';
import Table from 'cli-table3';
import { CsvData, isNumeric } from './parser';

export function printTable(data: CsvData, options: { maxWidth?: number } = {}): void {
  if (data.headers.length === 0) {
    console.log('(empty)');
    return;
  }

  const table = new Table({
    head: data.headers.map((h) => chalk.cyan.bold(h)),
    style: {
      head: [],
      border: ['grey'],
    },
  });

  for (const row of data.rows) {
    const values = data.headers.map((h) => {
      const val = row[h] ?? '';
      if (isNumeric(val)) {
        return chalk.yellow(val);
      }
      if (val.toLowerCase() === 'true' || val.toLowerCase() === 'false') {
        return chalk.magenta(val);
      }
      return val;
    });
    table.push(values);
  }

  console.log(table.toString());
}

export function toCSVString(data: CsvData): string {
  const escape = (v: string) => {
    if (v.includes(',') || v.includes('"') || v.includes('\n')) {
      return '"' + v.replace(/"/g, '""') + '"';
    }
    return v;
  };

  const lines: string[] = [];
  lines.push(data.headers.map(escape).join(','));
  for (const row of data.rows) {
    lines.push(data.headers.map((h) => escape(row[h] ?? '')).join(','));
  }
  return lines.join('\n');
}
