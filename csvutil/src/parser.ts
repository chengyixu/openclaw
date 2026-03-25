import { parse } from 'csv-parse/sync';
import * as fs from 'fs';

export interface CsvData {
  headers: string[];
  rows: Record<string, string>[];
}

export function parseCSV(input: string): CsvData {
  const records: string[][] = parse(input, {
    skip_empty_lines: true,
    relax_column_count: true,
  });

  if (records.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = records[0];
  const rows = records.slice(1).map((row) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      obj[h] = row[i] ?? '';
    });
    return obj;
  });

  return { headers, rows };
}

export function readCSVFile(filePath: string): CsvData {
  if (!fs.existsSync(filePath)) {
    console.error(`Error: File not found: ${filePath}`);
    process.exit(1);
  }
  const content = fs.readFileSync(filePath, 'utf-8');
  return parseCSV(content);
}

export function readInput(filePath?: string): Promise<CsvData> {
  if (filePath) {
    return Promise.resolve(readCSVFile(filePath));
  }

  // Read from stdin
  return new Promise((resolve, reject) => {
    let data = '';
    process.stdin.setEncoding('utf-8');
    process.stdin.on('data', (chunk) => {
      data += chunk;
    });
    process.stdin.on('end', () => {
      try {
        resolve(parseCSV(data));
      } catch (e) {
        reject(e);
      }
    });
    process.stdin.on('error', reject);

    // If stdin is a TTY (no pipe), error out
    if (process.stdin.isTTY) {
      console.error('Error: No file specified and no data piped to stdin.');
      process.exit(1);
    }
  });
}

export function isNumeric(value: string): boolean {
  if (value === '') return false;
  return !isNaN(Number(value));
}

export function toNumber(value: string): number {
  return Number(value);
}
