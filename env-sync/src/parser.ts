import * as fs from 'fs';
import * as path from 'path';

export interface EnvEntry {
  key: string;
  value: string;
  comment?: string;       // inline comment
  leadingComments: string[]; // comment lines above this entry
  line: number;
}

export interface EnvFile {
  entries: EnvEntry[];
  filePath: string;
  /** Map of key -> EnvEntry for quick lookup */
  map: Map<string, EnvEntry>;
}

/**
 * Parse a .env file into structured entries.
 * Handles:
 *  - KEY=VALUE
 *  - KEY="VALUE" / KEY='VALUE'
 *  - # comments (leading and inline)
 *  - Empty lines
 *  - export KEY=VALUE
 */
export function parseEnvFile(filePath: string): EnvFile {
  const absolutePath = path.resolve(filePath);
  if (!fs.existsSync(absolutePath)) {
    throw new Error(`File not found: ${absolutePath}`);
  }

  const content = fs.readFileSync(absolutePath, 'utf-8');
  return parseEnvString(content, absolutePath);
}

export function parseEnvString(content: string, filePath: string = '<string>'): EnvFile {
  const lines = content.split(/\r?\n/);
  const entries: EnvEntry[] = [];
  const leadingComments: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    // Skip empty lines
    if (trimmed === '') {
      // Reset leading comments on blank line boundary
      if (leadingComments.length > 0) {
        leadingComments.length = 0;
      }
      continue;
    }

    // Comment line
    if (trimmed.startsWith('#')) {
      leadingComments.push(trimmed);
      continue;
    }

    // Parse KEY=VALUE
    const match = trimmed.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)=(.*)/);
    if (!match) {
      continue; // skip malformed lines
    }

    const key = match[1];
    let rawValue = match[2];
    let comment: string | undefined;

    // Handle quoted values
    if (rawValue.startsWith('"')) {
      const endQuote = rawValue.indexOf('"', 1);
      if (endQuote !== -1) {
        const afterQuote = rawValue.slice(endQuote + 1).trim();
        if (afterQuote.startsWith('#')) {
          comment = afterQuote;
        }
        rawValue = rawValue.slice(1, endQuote);
      } else {
        rawValue = rawValue.slice(1);
      }
    } else if (rawValue.startsWith("'")) {
      const endQuote = rawValue.indexOf("'", 1);
      if (endQuote !== -1) {
        const afterQuote = rawValue.slice(endQuote + 1).trim();
        if (afterQuote.startsWith('#')) {
          comment = afterQuote;
        }
        rawValue = rawValue.slice(1, endQuote);
      } else {
        rawValue = rawValue.slice(1);
      }
    } else {
      // Unquoted: split on first # for inline comment
      const hashIndex = rawValue.indexOf(' #');
      if (hashIndex !== -1) {
        comment = rawValue.slice(hashIndex + 1).trim();
        rawValue = rawValue.slice(0, hashIndex).trim();
      }
    }

    entries.push({
      key,
      value: rawValue,
      comment,
      leadingComments: [...leadingComments],
      line: i + 1,
    });

    leadingComments.length = 0;
  }

  const map = new Map<string, EnvEntry>();
  for (const entry of entries) {
    map.set(entry.key, entry);
  }

  return { entries, filePath, map };
}

/**
 * Find all .env* files in a directory.
 */
export function findEnvFiles(dir: string): string[] {
  const absoluteDir = path.resolve(dir);
  if (!fs.existsSync(absoluteDir)) {
    throw new Error(`Directory not found: ${absoluteDir}`);
  }

  const files = fs.readdirSync(absoluteDir);
  const envFiles = files.filter(f => {
    return /^\.env(\..+)?$/.test(f);
  });

  return envFiles.map(f => path.join(absoluteDir, f)).sort();
}

/**
 * Generate .env.example content from an EnvFile (strip values, keep keys + comments).
 */
export function generateExample(envFile: EnvFile): string {
  const lines: string[] = [];

  for (const entry of envFile.entries) {
    // Add leading comments
    for (const c of entry.leadingComments) {
      lines.push(c);
    }

    let line = `${entry.key}=`;
    if (entry.comment) {
      line += ` ${entry.comment}`;
    }
    lines.push(line);
  }

  return lines.join('\n') + '\n';
}
