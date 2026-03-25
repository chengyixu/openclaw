import { readCSVFile, CsvData } from '../parser';
import { printTable, toCSVString } from '../formatter';

export async function joinCommand(
  fileA: string,
  fileB: string,
  options: { on: string; type?: string; csv?: boolean }
): Promise<void> {
  const dataA = readCSVFile(fileA);
  const dataB = readCSVFile(fileB);

  const joinCol = options.on;
  const joinType = (options.type ?? 'inner').toLowerCase();

  // Resolve column names case-insensitively
  const colA = dataA.headers.find((h) => h.toLowerCase() === joinCol.toLowerCase());
  const colB = dataB.headers.find((h) => h.toLowerCase() === joinCol.toLowerCase());

  if (!colA) {
    console.error(`Error: Column "${joinCol}" not found in first file. Available: ${dataA.headers.join(', ')}`);
    process.exit(1);
  }
  if (!colB) {
    console.error(`Error: Column "${joinCol}" not found in second file. Available: ${dataB.headers.join(', ')}`);
    process.exit(1);
  }

  // Build index for B
  const bIndex = new Map<string, Record<string, string>[]>();
  for (const row of dataB.rows) {
    const key = row[colB] ?? '';
    if (!bIndex.has(key)) bIndex.set(key, []);
    bIndex.get(key)!.push(row);
  }

  // Merged headers: all of A + B headers not in A
  const bOnlyHeaders = dataB.headers.filter(
    (h) => h.toLowerCase() !== colA!.toLowerCase() && !dataA.headers.some((ah) => ah.toLowerCase() === h.toLowerCase())
  );
  // For overlapping non-join columns, suffix with _b
  const bRenamedHeaders = dataB.headers
    .filter((h) => h.toLowerCase() !== colB!.toLowerCase())
    .map((h) => {
      if (dataA.headers.some((ah) => ah.toLowerCase() === h.toLowerCase())) {
        return h + '_b';
      }
      return h;
    });

  const mergedHeaders = [...dataA.headers, ...bRenamedHeaders];
  const resultRows: Record<string, string>[] = [];

  const usedBKeys = new Set<string>();

  for (const rowA of dataA.rows) {
    const key = rowA[colA] ?? '';
    const matchesB = bIndex.get(key);

    if (matchesB && matchesB.length > 0) {
      usedBKeys.add(key);
      for (const rowB of matchesB) {
        const merged: Record<string, string> = { ...rowA };
        const bHeaders = dataB.headers.filter((h) => h.toLowerCase() !== colB!.toLowerCase());
        bHeaders.forEach((h) => {
          const destKey = dataA.headers.some((ah) => ah.toLowerCase() === h.toLowerCase())
            ? h + '_b'
            : h;
          merged[destKey] = rowB[h] ?? '';
        });
        resultRows.push(merged);
      }
    } else if (joinType === 'left' || joinType === 'full') {
      const merged: Record<string, string> = { ...rowA };
      bRenamedHeaders.forEach((h) => {
        merged[h] = '';
      });
      resultRows.push(merged);
    }
  }

  // For right/full joins, add unmatched B rows
  if (joinType === 'right' || joinType === 'full') {
    for (const rowB of dataB.rows) {
      const key = rowB[colB] ?? '';
      if (!usedBKeys.has(key)) {
        const merged: Record<string, string> = {};
        dataA.headers.forEach((h) => {
          if (h.toLowerCase() === colA!.toLowerCase()) {
            merged[h] = rowB[colB] ?? '';
          } else {
            merged[h] = '';
          }
        });
        const bHeaders = dataB.headers.filter((h) => h.toLowerCase() !== colB!.toLowerCase());
        bHeaders.forEach((h) => {
          const destKey = dataA.headers.some((ah) => ah.toLowerCase() === h.toLowerCase())
            ? h + '_b'
            : h;
          merged[destKey] = rowB[h] ?? '';
        });
        resultRows.push(merged);
      }
    }
  }

  const result: CsvData = { headers: mergedHeaders, rows: resultRows };

  if (options.csv) {
    console.log(toCSVString(result));
  } else {
    printTable(result);
    console.log(`\nJoin result: ${resultRows.length} rows (${joinType} join on "${joinCol}").`);
  }
}
