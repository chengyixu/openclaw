import * as fs from 'node:fs';
import * as path from 'node:path';
import { Recording, DiffEntry } from './types';
import { c, methodColor } from './colors';

function loadDir(dir: string): Map<string, Recording> {
  const map = new Map<string, Recording>();
  const absDir = path.resolve(dir);

  if (!fs.existsSync(absDir)) {
    console.error(c.red(`Directory not found: ${absDir}`));
    process.exit(1);
  }

  const files = fs.readdirSync(absDir).filter(f => f.endsWith('.json'));
  for (const file of files) {
    try {
      const rec: Recording = JSON.parse(fs.readFileSync(path.join(absDir, file), 'utf-8'));
      const key = `${rec.method}:${rec.path}`;
      map.set(key, rec);
    } catch {
      // skip invalid files
    }
  }
  return map;
}

function diffJson(a: any, b: any, prefix = ''): string[] {
  const changes: string[] = [];
  const allKeys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);

  for (const key of allKeys) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (!(key in (a || {}))) {
      changes.push(`  ${c.green('+')} ${fullKey}: ${JSON.stringify(b[key])}`);
    } else if (!(key in (b || {}))) {
      changes.push(`  ${c.red('-')} ${fullKey}: ${JSON.stringify(a[key])}`);
    } else if (typeof a[key] === 'object' && typeof b[key] === 'object' && a[key] !== null && b[key] !== null) {
      changes.push(...diffJson(a[key], b[key], fullKey));
    } else if (JSON.stringify(a[key]) !== JSON.stringify(b[key])) {
      changes.push(`  ${c.red('-')} ${fullKey}: ${JSON.stringify(a[key])}`);
      changes.push(`  ${c.green('+')} ${fullKey}: ${JSON.stringify(b[key])}`);
    }
  }

  return changes;
}

export function runDiff(oldDir: string, newDir: string): void {
  const oldRecs = loadDir(oldDir);
  const newRecs = loadDir(newDir);

  const allKeys = new Set([...oldRecs.keys(), ...newRecs.keys()]);
  const diffs: DiffEntry[] = [];

  console.log('');
  console.log(`  ${c.bgCyan(' api-mock ')} ${c.bold('DIFF')}`);
  console.log('');
  console.log(`  ${c.dim('Old:')} ${path.resolve(oldDir)}/`);
  console.log(`  ${c.dim('New:')} ${path.resolve(newDir)}/`);
  console.log('');

  let hasChanges = false;

  for (const key of Array.from(allKeys).sort()) {
    const [method, p] = key.split(':');
    const oldRec = oldRecs.get(key);
    const newRec = newRecs.get(key);

    if (!oldRec && newRec) {
      hasChanges = true;
      console.log(`${c.green('+ ADDED')}   ${methodColor(method.padEnd(7))} ${p}`);
      console.log(`  ${c.dim(`Status: ${newRec.statusCode}`)}`);
      console.log('');
    } else if (oldRec && !newRec) {
      hasChanges = true;
      console.log(`${c.red('- REMOVED')} ${methodColor(method.padEnd(7))} ${p}`);
      console.log('');
    } else if (oldRec && newRec) {
      const changes: string[] = [];

      // Compare status
      if (oldRec.statusCode !== newRec.statusCode) {
        changes.push(`  ${c.dim('Status:')} ${c.red(String(oldRec.statusCode))} -> ${c.green(String(newRec.statusCode))}`);
      }

      // Compare response headers
      const headerDiff = diffJson(oldRec.responseHeaders, newRec.responseHeaders);
      if (headerDiff.length > 0) {
        changes.push(`  ${c.dim('Response Headers:')}`);
        changes.push(...headerDiff.map(l => '  ' + l));
      }

      // Compare response body (try as JSON)
      let oldBody: any, newBody: any;
      try { oldBody = JSON.parse(oldRec.responseBody); } catch { oldBody = oldRec.responseBody; }
      try { newBody = JSON.parse(newRec.responseBody); } catch { newBody = newRec.responseBody; }

      if (typeof oldBody === 'object' && typeof newBody === 'object') {
        const bodyDiff = diffJson(oldBody, newBody);
        if (bodyDiff.length > 0) {
          changes.push(`  ${c.dim('Response Body:')}`);
          changes.push(...bodyDiff.map(l => '  ' + l));
        }
      } else if (oldRec.responseBody !== newRec.responseBody) {
        changes.push(`  ${c.dim('Response Body: changed (non-JSON)')}`);
      }

      if (changes.length > 0) {
        hasChanges = true;
        console.log(`${c.yellow('~ MODIFIED')} ${methodColor(method.padEnd(7))} ${p}`);
        for (const line of changes) console.log(line);
        console.log('');
      }
    }
  }

  if (!hasChanges) {
    console.log(`  ${c.green('No differences found.')}`);
    console.log('');
  }

  // Summary
  const added = Array.from(allKeys).filter(k => !oldRecs.has(k) && newRecs.has(k)).length;
  const removed = Array.from(allKeys).filter(k => oldRecs.has(k) && !newRecs.has(k)).length;
  const modified = Array.from(allKeys).filter(k => {
    const o = oldRecs.get(k);
    const n = newRecs.get(k);
    if (!o || !n) return false;
    return JSON.stringify(o) !== JSON.stringify(n);
  }).length;

  console.log(c.dim('  ────────────────────────────────'));
  console.log(`  ${c.green(`${added} added`)}  ${c.red(`${removed} removed`)}  ${c.yellow(`${modified} modified`)}`);
  console.log('');
}
