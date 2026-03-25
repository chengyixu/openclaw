import { readInput, CsvData } from '../parser';
import { printTable, toCSVString } from '../formatter';

export async function selectCommand(
  file: string | undefined,
  columns: string,
  options: { csv?: boolean }
): Promise<void> {
  const data = await readInput(file);

  const selectedCols = columns.split(',').map((c) => c.trim());

  // Validate columns exist (case-insensitive matching)
  const resolvedCols: string[] = [];
  for (const col of selectedCols) {
    const found = data.headers.find((h) => h.toLowerCase() === col.toLowerCase());
    if (!found) {
      console.error(`Error: Column "${col}" not found. Available: ${data.headers.join(', ')}`);
      process.exit(1);
    }
    resolvedCols.push(found);
  }

  const result: CsvData = {
    headers: resolvedCols,
    rows: data.rows.map((row) => {
      const obj: Record<string, string> = {};
      resolvedCols.forEach((c) => {
        obj[c] = row[c] ?? '';
      });
      return obj;
    }),
  };

  if (options.csv) {
    console.log(toCSVString(result));
  } else {
    printTable(result);
  }
}
