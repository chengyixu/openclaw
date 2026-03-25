/**
 * Input reader: handles files, URLs, stdin, and glob patterns.
 */

import * as fs from 'fs';
import * as path from 'path';

export interface ReadResult {
  source: string;
  data: unknown;
}

/**
 * Check if a string is a URL.
 */
export function isUrl(input: string): boolean {
  return /^https?:\/\//i.test(input);
}

/**
 * Read JSON from a file path.
 */
export function readJsonFile(filePath: string): ReadResult {
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`File not found: ${resolved}`);
  }
  const content = fs.readFileSync(resolved, 'utf-8');
  try {
    return { source: filePath, data: JSON.parse(content) };
  } catch {
    throw new Error(`Invalid JSON in file: ${filePath}`);
  }
}

/**
 * Read JSON from a URL using dynamic import of node-fetch.
 */
export async function readJsonUrl(url: string): Promise<ReadResult> {
  // Use native fetch if available (Node 18+), otherwise dynamic import node-fetch
  let fetchFn: typeof globalThis.fetch;
  if (typeof globalThis.fetch === 'function') {
    fetchFn = globalThis.fetch;
  } else {
    const mod = await import('node-fetch');
    fetchFn = mod.default as unknown as typeof globalThis.fetch;
  }

  const response = await fetchFn(url);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText} — ${url}`);
  }
  const text = await response.text();
  try {
    return { source: url, data: JSON.parse(text) };
  } catch {
    throw new Error(`Invalid JSON from URL: ${url}`);
  }
}

/**
 * Read JSON from stdin (non-blocking check).
 */
export async function readStdin(): Promise<ReadResult | null> {
  if (process.stdin.isTTY) {
    return null;
  }

  return new Promise((resolve, reject) => {
    let data = '';
    process.stdin.setEncoding('utf-8');
    process.stdin.on('data', (chunk: string) => {
      data += chunk;
    });
    process.stdin.on('end', () => {
      if (!data.trim()) {
        resolve(null);
        return;
      }
      try {
        resolve({ source: 'stdin', data: JSON.parse(data) });
      } catch {
        reject(new Error('Invalid JSON from stdin'));
      }
    });
    process.stdin.on('error', reject);
  });
}

/**
 * Expand glob patterns in file arguments.
 * Simple implementation: the shell usually expands globs, but we handle
 * the case where it doesn't (e.g., Windows or quoted globs).
 */
export function expandGlobs(patterns: string[]): string[] {
  const results: string[] = [];

  for (const pattern of patterns) {
    if (isUrl(pattern)) {
      results.push(pattern);
      continue;
    }

    // If the pattern contains glob chars and the file doesn't exist literally
    if ((pattern.includes('*') || pattern.includes('?')) && !fs.existsSync(pattern)) {
      const dir = path.dirname(pattern);
      const base = path.basename(pattern);
      const regex = globToRegex(base);
      const resolvedDir = path.resolve(dir || '.');

      if (fs.existsSync(resolvedDir)) {
        const entries = fs.readdirSync(resolvedDir);
        const matches = entries.filter(e => regex.test(e)).sort();
        for (const match of matches) {
          results.push(path.join(resolvedDir, match));
        }
      }

      if (results.length === 0) {
        // No matches, keep original (will error later)
        results.push(pattern);
      }
    } else {
      results.push(pattern);
    }
  }

  return results;
}

function globToRegex(glob: string): RegExp {
  const escaped = glob
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.');
  return new RegExp(`^${escaped}$`);
}
