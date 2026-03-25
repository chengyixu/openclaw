import * as fs from 'fs';
import * as path from 'path';
import { matchAnyGlob } from './glob';

export interface WatcherOptions {
  patterns: string[];
  ignorePatterns: string[];
  debounceMs: number;
  onChange: (filePath: string) => void;
}

/**
 * Recursively discover directories to watch.
 * We use fs.watch on each directory (recursive option is only reliable on macOS/Windows).
 */
function walkDirs(dir: string, ignore: string[]): string[] {
  const dirs: string[] = [dir];
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) {
        const full = path.join(dir, entry.name);
        const relative = path.relative(process.cwd(), full).replace(/\\/g, '/');
        // Always ignore .git
        if (entry.name === '.git') continue;
        if (matchAnyGlob(relative, ignore) || matchAnyGlob(entry.name, ignore)) continue;
        dirs.push(...walkDirs(full, ignore));
      }
    }
  } catch {
    // permission denied, etc.
  }
  return dirs;
}

export function startWatcher(options: WatcherOptions): () => void {
  const { patterns, ignorePatterns, debounceMs, onChange } = options;
  const watchers: fs.FSWatcher[] = [];
  let debounceTimer: NodeJS.Timeout | null = null;
  let lastFile = '';

  // Default ignore patterns
  const defaultIgnore = ['node_modules', '.git', 'dist', '.next', '.cache', 'coverage'];
  const allIgnore = [...new Set([...defaultIgnore, ...ignorePatterns])];

  const handleChange = (dir: string) => (_event: string, filename: string | null) => {
    if (!filename) return;

    const fullPath = path.join(dir, filename);
    const relativePath = path.relative(process.cwd(), fullPath).replace(/\\/g, '/');

    // Check ignore patterns
    if (matchAnyGlob(relativePath, allIgnore)) return;
    if (matchAnyGlob(filename, allIgnore)) return;

    // Check if file matches any watch pattern
    if (!matchAnyGlob(relativePath, patterns)) return;

    // Debounce
    lastFile = relativePath;
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      onChange(lastFile);
    }, debounceMs);
  };

  // Determine base directories from patterns
  const baseDirs = new Set<string>();
  for (const pattern of patterns) {
    // Extract the static prefix before any glob characters
    const parts = pattern.split('/');
    const staticParts: string[] = [];
    for (const part of parts) {
      if (part.includes('*') || part.includes('?') || part.includes('{') || part.includes('[')) break;
      staticParts.push(part);
    }
    const base = staticParts.length > 0 ? staticParts.join('/') : '.';
    baseDirs.add(base);
  }

  // If no specific base dirs, watch cwd
  if (baseDirs.size === 0) baseDirs.add('.');

  for (const baseDir of baseDirs) {
    const absBase = path.resolve(process.cwd(), baseDir);

    // Check if platform supports recursive watching (macOS and Windows do)
    const supportsRecursive = process.platform === 'darwin' || process.platform === 'win32';

    if (supportsRecursive) {
      try {
        const watcher = fs.watch(absBase, { recursive: true }, handleChange(absBase));
        watcher.on('error', () => {}); // Silently ignore errors
        watchers.push(watcher);
      } catch {
        // Directory doesn't exist yet, ignore
      }
    } else {
      // Linux: manually walk and watch each directory
      const dirs = walkDirs(absBase, allIgnore);
      for (const dir of dirs) {
        try {
          const watcher = fs.watch(dir, handleChange(dir));
          watcher.on('error', () => {});
          watchers.push(watcher);
        } catch {
          // ignore
        }
      }
    }
  }

  // Return cleanup function
  return () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    for (const w of watchers) {
      w.close();
    }
  };
}
