/**
 * Parse a .env file into a key-value map, preserving order and comments.
 */
export interface EnvEntry {
  key: string;
  value: string;
  line: number;
  raw: string;
}

export interface ParseResult {
  entries: EnvEntry[];
  comments: string[];
  errors: string[];
}

/**
 * Parse .env file content into structured entries
 */
export function parseEnv(content: string): ParseResult {
  const lines = content.split('\n');
  const entries: EnvEntry[] = [];
  const comments: string[] = [];
  const errors: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const trimmed = raw.trim();

    // Skip empty lines
    if (!trimmed) continue;

    // Comments
    if (trimmed.startsWith('#')) {
      comments.push(trimmed);
      continue;
    }

    // Parse KEY=VALUE
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) {
      errors.push(`Line ${i + 1}: Invalid format (no '=' found): ${trimmed}`);
      continue;
    }

    const key = trimmed.substring(0, eqIndex).trim();
    let value = trimmed.substring(eqIndex + 1).trim();

    // Remove surrounding quotes
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (!key.match(/^[A-Za-z_][A-Za-z0-9_]*$/)) {
      errors.push(`Line ${i + 1}: Invalid key name: ${key}`);
      continue;
    }

    entries.push({ key, value, line: i + 1, raw });
  }

  return { entries, comments, errors };
}

/**
 * Serialize entries back to .env format
 */
export function serializeEnv(entries: EnvEntry[]): string {
  return entries.map((e) => `${e.key}=${e.value}`).join('\n') + '\n';
}

/**
 * Convert entries to JSON
 */
export function toJson(entries: EnvEntry[]): string {
  const obj: Record<string, string> = {};
  for (const e of entries) {
    obj[e.key] = e.value;
  }
  return JSON.stringify(obj, null, 2) + '\n';
}

/**
 * Convert entries to YAML
 */
export function toYaml(entries: EnvEntry[]): string {
  return entries.map((e) => {
    const needsQuote = e.value.includes(':') || e.value.includes('#') || e.value.includes(' ') || e.value === '' || e.value === 'true' || e.value === 'false' || !isNaN(Number(e.value));
    const val = needsQuote ? `"${e.value.replace(/"/g, '\\"')}"` : e.value;
    return `${e.key}: ${val}`;
  }).join('\n') + '\n';
}

/**
 * Convert entries to shell export format
 */
export function toShell(entries: EnvEntry[]): string {
  return entries.map((e) => `export ${e.key}="${e.value.replace(/"/g, '\\"')}"`).join('\n') + '\n';
}
