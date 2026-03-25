import * as YAML from 'yaml';
import * as fs from 'fs';
import { DiffResult, DiffEntry } from './types';

export function diffFiles(file1: string, file2: string): DiffResult {
  if (!fs.existsSync(file1)) {
    throw new Error(`File not found: ${file1}`);
  }
  if (!fs.existsSync(file2)) {
    throw new Error(`File not found: ${file2}`);
  }

  const content1 = fs.readFileSync(file1, 'utf-8');
  const content2 = fs.readFileSync(file2, 'utf-8');

  const data1 = YAML.parse(content1);
  const data2 = YAML.parse(content2);

  const differences: DiffEntry[] = [];
  compareValues(data1, data2, '', differences);

  return {
    file1,
    file2,
    identical: differences.length === 0,
    differences,
  };
}

function compareValues(
  val1: unknown,
  val2: unknown,
  path: string,
  diffs: DiffEntry[]
): void {
  if (val1 === val2) return;

  if (val1 === null || val1 === undefined) {
    if (val2 !== null && val2 !== undefined) {
      diffs.push({ path: path || '(root)', type: 'added', newValue: val2 });
    }
    return;
  }

  if (val2 === null || val2 === undefined) {
    diffs.push({ path: path || '(root)', type: 'removed', oldValue: val1 });
    return;
  }

  if (typeof val1 !== typeof val2) {
    diffs.push({ path: path || '(root)', type: 'changed', oldValue: val1, newValue: val2 });
    return;
  }

  if (Array.isArray(val1) && Array.isArray(val2)) {
    const maxLen = Math.max(val1.length, val2.length);
    for (let i = 0; i < maxLen; i++) {
      const itemPath = `${path}[${i}]`;
      if (i >= val1.length) {
        diffs.push({ path: itemPath, type: 'added', newValue: val2[i] });
      } else if (i >= val2.length) {
        diffs.push({ path: itemPath, type: 'removed', oldValue: val1[i] });
      } else {
        compareValues(val1[i], val2[i], itemPath, diffs);
      }
    }
    return;
  }

  if (typeof val1 === 'object' && typeof val2 === 'object' && !Array.isArray(val1) && !Array.isArray(val2)) {
    const obj1 = val1 as Record<string, unknown>;
    const obj2 = val2 as Record<string, unknown>;
    const allKeys = new Set([...Object.keys(obj1), ...Object.keys(obj2)]);

    for (const key of allKeys) {
      const keyPath = path ? `${path}.${key}` : key;
      if (!(key in obj1)) {
        diffs.push({ path: keyPath, type: 'added', newValue: obj2[key] });
      } else if (!(key in obj2)) {
        diffs.push({ path: keyPath, type: 'removed', oldValue: obj1[key] });
      } else {
        compareValues(obj1[key], obj2[key], keyPath, diffs);
      }
    }
    return;
  }

  if (val1 !== val2) {
    diffs.push({ path: path || '(root)', type: 'changed', oldValue: val1, newValue: val2 });
  }
}
