import * as YAML from 'yaml';
import * as fs from 'fs';
import * as path from 'path';

export type ConvertTarget = 'json' | 'yaml';

export function convertFile(filePath: string, target: ConvertTarget, outputPath?: string): string {
  if (!fs.existsSync(filePath)) {
    throw new Error(`File not found: ${filePath}`);
  }

  const content = fs.readFileSync(filePath, 'utf-8');
  const ext = path.extname(filePath).toLowerCase();
  let result: string;

  if (target === 'json') {
    // YAML -> JSON
    const data = YAML.parse(content);
    result = JSON.stringify(data, null, 2) + '\n';
  } else {
    // JSON -> YAML
    let data: unknown;
    if (ext === '.json') {
      data = JSON.parse(content);
    } else {
      data = YAML.parse(content);
    }
    const doc = new YAML.Document(data);
    result = '---\n' + doc.toString() + '\n';
  }

  if (outputPath) {
    fs.writeFileSync(outputPath, result, 'utf-8');
  }

  return result;
}
