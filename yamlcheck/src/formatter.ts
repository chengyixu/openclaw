import * as YAML from 'yaml';
import * as fs from 'fs';

export interface FormatOptions {
  indent: number;
  lineWidth: number;
  singleQuote: boolean;
  sortKeys: boolean;
  inPlace: boolean;
}

const DEFAULT_FORMAT_OPTIONS: FormatOptions = {
  indent: 2,
  lineWidth: 120,
  singleQuote: false,
  sortKeys: false,
  inPlace: false,
};

export function formatFile(filePath: string, options: Partial<FormatOptions> = {}): string {
  const opts: FormatOptions = { ...DEFAULT_FORMAT_OPTIONS, ...options };

  if (!fs.existsSync(filePath)) {
    throw new Error(`File not found: ${filePath}`);
  }

  const content = fs.readFileSync(filePath, 'utf-8');
  const doc = YAML.parseDocument(content);

  if (doc.errors.length > 0) {
    throw new Error(`Cannot format file with syntax errors:\n${doc.errors.map(e => e.message).join('\n')}`);
  }

  if (opts.sortKeys) {
    sortDocKeys(doc);
  }

  const formatted = doc.toString({
    indent: opts.indent,
    lineWidth: opts.lineWidth,
    singleQuote: opts.singleQuote,
  });

  // Ensure document starts with ---
  let result = formatted;
  if (!result.startsWith('---')) {
    result = '---\n' + result;
  }

  // Ensure trailing newline
  if (!result.endsWith('\n')) {
    result += '\n';
  }

  if (opts.inPlace) {
    fs.writeFileSync(filePath, result, 'utf-8');
  }

  return result;
}

function sortDocKeys(doc: YAML.Document): void {
  if (YAML.isMap(doc.contents)) {
    sortMapKeys(doc.contents);
  }
}

function sortMapKeys(node: YAML.YAMLMap): void {
  node.items.sort((a, b) => {
    const aKey = String(YAML.isScalar(a.key) ? a.key.value : a.key);
    const bKey = String(YAML.isScalar(b.key) ? b.key.value : b.key);
    return aKey.localeCompare(bKey);
  });

  for (const item of node.items) {
    if (YAML.isMap(item.value)) {
      sortMapKeys(item.value);
    } else if (YAML.isSeq(item.value)) {
      for (const seqItem of item.value.items) {
        if (YAML.isMap(seqItem)) {
          sortMapKeys(seqItem);
        }
      }
    }
  }
}
