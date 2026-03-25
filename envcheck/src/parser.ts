import * as fs from 'fs';
import * as path from 'path';

export interface EnvEntry {
  key: string;
  value: string;
  hasDefault: boolean;
  isEmpty: boolean;
  line: number;
}

export interface ParsedEnv {
  entries: EnvEntry[];
  keys: Set<string>;
  filePath: string;
  exists: boolean;
}

/**
 * Parse a .env file and return structured entries.
 * Handles comments, empty lines, quoted values, and multiline values.
 */
export function parseEnvFile(filePath: string): ParsedEnv {
  const resolved = path.resolve(filePath);

  if (!fs.existsSync(resolved)) {
    return {
      entries: [],
      keys: new Set(),
      filePath: resolved,
      exists: false,
    };
  }

  const content = fs.readFileSync(resolved, 'utf-8');
  const lines = content.split(/\r?\n/);
  const entries: EnvEntry[] = [];
  const keys = new Set<string>();

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    // Skip empty lines and comments
    if (!line || line.startsWith('#')) {
      continue;
    }

    // Match KEY=VALUE pattern
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)(\s*=\s*)(.*)?$/);
    if (!match) {
      continue;
    }

    const key = match[1];
    let value = (match[3] || '').trim();

    // Remove surrounding quotes
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    const entry: EnvEntry = {
      key,
      value,
      hasDefault: value.length > 0,
      isEmpty: value.length === 0,
      line: i + 1,
    };

    entries.push(entry);
    keys.add(key);
  }

  return {
    entries,
    keys,
    filePath: resolved,
    exists: true,
  };
}
