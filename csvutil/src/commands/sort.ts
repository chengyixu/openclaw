import { readInput, CsvData, isNumeric, toNumber } from '../parser';
import { printTable, toCSVString } from '../formatter';

export async function sortCommand(
  file: string | undefined,
  options: { by: string; desc?: boolean; csv?: boolean }
): Promise<void> {
  const data = await readInput(file);

  const sortCol = data.headers.find((h) => h.toLowerCase() === options.by.toLowerCase());
  if (!sortCol) {
    console.error(`Error: Column "${options.by}" not found. Available: ${data.headers.join(', ')}`);
    process.exit(1);
  }

  const sorted = [...data.rows].sort((a, b) => {
    const va = a[sortCol] ?? '';
    const vb = b[sortCol] ?? '';

    let cmp: number;
    if (isNumeric(va) && isNumeric(vb)) {
      cmp = toNumber(va) - toNumber(vb);
    } else {
      cmp = va.localeCompare(vb, undefined, { numeric: true, sensitivity: 'base' });
    }

    return options.desc ? -cmp : cmp;
  });

  const result: CsvData = { headers: data.headers, rows: sorted };

  if (options.csv) {
    console.log(toCSVString(result));
  } else {
    printTable(result);
  }
}
