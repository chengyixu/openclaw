import chalk from 'chalk';
import { readInput } from '../parser';

export async function uniqueCommand(
  file: string | undefined,
  options: { column: string; count?: boolean }
): Promise<void> {
  const data = await readInput(file);

  const col = data.headers.find((h) => h.toLowerCase() === options.column.toLowerCase());
  if (!col) {
    console.error(`Error: Column "${options.column}" not found. Available: ${data.headers.join(', ')}`);
    process.exit(1);
  }

  const valueCounts = new Map<string, number>();
  for (const row of data.rows) {
    const val = row[col] ?? '';
    valueCounts.set(val, (valueCounts.get(val) ?? 0) + 1);
  }

  // Sort by count descending
  const sorted = [...valueCounts.entries()].sort((a, b) => b[1] - a[1]);

  if (options.count) {
    console.log(chalk.cyan.bold(`\nUnique values in "${col}" (${sorted.length} distinct):\n`));
    for (const [value, count] of sorted) {
      const display = value === '' ? chalk.dim('(empty)') : value;
      console.log(`  ${display}  ${chalk.grey('x')} ${chalk.yellow(String(count))}`);
    }
  } else {
    for (const [value] of sorted) {
      console.log(value);
    }
  }
}
