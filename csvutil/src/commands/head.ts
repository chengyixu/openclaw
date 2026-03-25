import { readInput, CsvData } from '../parser';
import { printTable, toCSVString } from '../formatter';

export async function headCommand(
  file: string | undefined,
  options: { n: string; csv?: boolean }
): Promise<void> {
  const data = await readInput(file);
  const count = parseInt(options.n, 10) || 10;

  const result: CsvData = {
    headers: data.headers,
    rows: data.rows.slice(0, count),
  };

  if (options.csv) {
    console.log(toCSVString(result));
  } else {
    printTable(result);
    console.log(`\nShowing first ${Math.min(count, data.rows.length)} of ${data.rows.length} rows.`);
  }
}

export async function tailCommand(
  file: string | undefined,
  options: { n: string; csv?: boolean }
): Promise<void> {
  const data = await readInput(file);
  const count = parseInt(options.n, 10) || 10;

  const result: CsvData = {
    headers: data.headers,
    rows: data.rows.slice(-count),
  };

  if (options.csv) {
    console.log(toCSVString(result));
  } else {
    printTable(result);
    console.log(`\nShowing last ${Math.min(count, data.rows.length)} of ${data.rows.length} rows.`);
  }
}
