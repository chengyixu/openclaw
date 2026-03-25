import { readInput } from '../parser';

export async function convertCommand(
  file: string | undefined,
  options: { to: string }
): Promise<void> {
  const data = await readInput(file);
  const format = options.to.toLowerCase();

  switch (format) {
    case 'json': {
      console.log(JSON.stringify(data.rows, null, 2));
      break;
    }

    case 'tsv': {
      const escape = (v: string) => v.replace(/\t/g, '\\t');
      console.log(data.headers.map(escape).join('\t'));
      for (const row of data.rows) {
        console.log(data.headers.map((h) => escape(row[h] ?? '')).join('\t'));
      }
      break;
    }

    case 'markdown':
    case 'md': {
      const escape = (v: string) => v.replace(/\|/g, '\\|');
      console.log('| ' + data.headers.map(escape).join(' | ') + ' |');
      console.log('| ' + data.headers.map(() => '---').join(' | ') + ' |');
      for (const row of data.rows) {
        console.log('| ' + data.headers.map((h) => escape(row[h] ?? '')).join(' | ') + ' |');
      }
      break;
    }

    case 'csv': {
      const escapeCSV = (v: string) => {
        if (v.includes(',') || v.includes('"') || v.includes('\n')) {
          return '"' + v.replace(/"/g, '""') + '"';
        }
        return v;
      };
      console.log(data.headers.map(escapeCSV).join(','));
      for (const row of data.rows) {
        console.log(data.headers.map((h) => escapeCSV(row[h] ?? '')).join(','));
      }
      break;
    }

    default:
      console.error(`Error: Unknown format "${format}". Supported: json, tsv, markdown, csv`);
      process.exit(1);
  }
}
