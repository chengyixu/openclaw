/**
 * JSON structural diff engine.
 * Deep comparison with path notation, ignore paths, sort-keys support,
 * and streaming-friendly architecture.
 */

export type ChangeType = 'added' | 'removed' | 'changed' | 'type_changed';

export interface Change {
  path: string;
  type: ChangeType;
  oldValue?: unknown;
  newValue?: unknown;
  oldType?: string;
  newType?: string;
}

export interface DiffOptions {
  ignorePaths?: string[];
  sortKeys?: boolean;
}

export interface DiffSummary {
  added: number;
  removed: number;
  changed: number;
  typeChanged: number;
  total: number;
}

function typeOf(v: unknown): string {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  return typeof v;
}

function formatPath(segments: string[]): string {
  if (segments.length === 0) return '$';
  return '$' + segments.map(s => {
    if (/^\d+$/.test(s)) return `[${s}]`;
    if (/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(s)) return `.${s}`;
    return `["${s}"]`;
  }).join('');
}

/**
 * Check if a path matches any of the ignore patterns.
 * Supports exact match and prefix match with wildcards.
 * E.g., "$.timestamp" matches path "$.timestamp"
 *        "$.data.*" matches "$.data.anything"
 */
function shouldIgnore(path: string, ignorePaths: string[]): boolean {
  for (const pattern of ignorePaths) {
    if (pattern === path) return true;
    // Wildcard: $.data.* matches $.data.foo, $.data.bar, etc.
    if (pattern.endsWith('.*')) {
      const prefix = pattern.slice(0, -2);
      if (path.startsWith(prefix + '.') || path.startsWith(prefix + '[')) return true;
    }
    // Prefix match: if the path starts with pattern + "." or pattern + "["
    if (path.startsWith(pattern + '.') || path.startsWith(pattern + '[')) return true;
  }
  return false;
}

/**
 * Recursively sort all keys in a JSON value (deep clone).
 */
function deepSortKeys(val: unknown): unknown {
  if (val === null || typeof val !== 'object') return val;
  if (Array.isArray(val)) return val.map(deepSortKeys);
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(val as Record<string, unknown>).sort()) {
    sorted[key] = deepSortKeys((val as Record<string, unknown>)[key]);
  }
  return sorted;
}

/**
 * Produce a list of structural changes between two JSON values.
 */
export function diff(a: unknown, b: unknown, options: DiffOptions = {}): Change[] {
  let valA = a;
  let valB = b;
  if (options.sortKeys) {
    valA = deepSortKeys(a);
    valB = deepSortKeys(b);
  }
  const changes = diffRecursive(valA, valB, []);

  if (options.ignorePaths && options.ignorePaths.length > 0) {
    return changes.filter(c => !shouldIgnore(c.path, options.ignorePaths!));
  }
  return changes;
}

function diffRecursive(a: unknown, b: unknown, path: string[]): Change[] {
  const changes: Change[] = [];
  const typeA = typeOf(a);
  const typeB = typeOf(b);

  // Type changed
  if (typeA !== typeB) {
    changes.push({
      path: formatPath(path),
      type: 'type_changed',
      oldValue: a,
      newValue: b,
      oldType: typeA,
      newType: typeB,
    });
    return changes;
  }

  // Both objects
  if (typeA === 'object' && a !== null && b !== null) {
    const objA = a as Record<string, unknown>;
    const objB = b as Record<string, unknown>;
    const allKeys = new Set([...Object.keys(objA), ...Object.keys(objB)]);

    for (const key of allKeys) {
      const inA = key in objA;
      const inB = key in objB;
      const childPath = [...path, key];

      if (inA && !inB) {
        changes.push({
          path: formatPath(childPath),
          type: 'removed',
          oldValue: objA[key],
        });
      } else if (!inA && inB) {
        changes.push({
          path: formatPath(childPath),
          type: 'added',
          newValue: objB[key],
        });
      } else {
        changes.push(...diffRecursive(objA[key], objB[key], childPath));
      }
    }
    return changes;
  }

  // Both arrays
  if (typeA === 'array') {
    const arrA = a as unknown[];
    const arrB = b as unknown[];
    const maxLen = Math.max(arrA.length, arrB.length);

    for (let i = 0; i < maxLen; i++) {
      const childPath = [...path, String(i)];
      if (i >= arrA.length) {
        changes.push({
          path: formatPath(childPath),
          type: 'added',
          newValue: arrB[i],
        });
      } else if (i >= arrB.length) {
        changes.push({
          path: formatPath(childPath),
          type: 'removed',
          oldValue: arrA[i],
        });
      } else {
        changes.push(...diffRecursive(arrA[i], arrB[i], childPath));
      }
    }
    return changes;
  }

  // Primitives
  if (a !== b) {
    changes.push({
      path: formatPath(path),
      type: 'changed',
      oldValue: a,
      newValue: b,
    });
  }

  return changes;
}

export function summarize(changes: Change[]): DiffSummary {
  const summary: DiffSummary = { added: 0, removed: 0, changed: 0, typeChanged: 0, total: changes.length };
  for (const c of changes) {
    if (c.type === 'added') summary.added++;
    else if (c.type === 'removed') summary.removed++;
    else if (c.type === 'changed') summary.changed++;
    else if (c.type === 'type_changed') summary.typeChanged++;
  }
  return summary;
}

/**
 * Diff two JSONL (newline-delimited JSON) strings line by line.
 * Returns an array of per-line results.
 */
export function diffJsonl(
  contentA: string,
  contentB: string,
  options: DiffOptions = {}
): { line: number; changes: Change[] }[] {
  const linesA = contentA.trim().split('\n').filter(l => l.trim());
  const linesB = contentB.trim().split('\n').filter(l => l.trim());
  const maxLines = Math.max(linesA.length, linesB.length);
  const results: { line: number; changes: Change[] }[] = [];

  for (let i = 0; i < maxLines; i++) {
    if (i >= linesA.length) {
      results.push({
        line: i + 1,
        changes: [{ path: `$`, type: 'added', newValue: JSON.parse(linesB[i]) }],
      });
    } else if (i >= linesB.length) {
      results.push({
        line: i + 1,
        changes: [{ path: `$`, type: 'removed', oldValue: JSON.parse(linesA[i]) }],
      });
    } else {
      const objA = JSON.parse(linesA[i]);
      const objB = JSON.parse(linesB[i]);
      const changes = diff(objA, objB, options);
      if (changes.length > 0) {
        results.push({ line: i + 1, changes });
      }
    }
  }

  return results;
}
