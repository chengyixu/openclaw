import * as fs from 'fs';
import * as path from 'path';
import { hashFile, Algorithm } from './hasher';

interface FileHash {
  file: string;
  hash: string;
}

/**
 * Recursively collect all file paths in a directory.
 */
function walkDir(dir: string, baseDir: string): string[] {
  const results: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      // Skip hidden directories and node_modules
      if (entry.name.startsWith('.') || entry.name === 'node_modules') {
        continue;
      }
      results.push(...walkDir(fullPath, baseDir));
    } else if (entry.isFile()) {
      results.push(path.relative(baseDir, fullPath));
    }
  }

  return results.sort();
}

/**
 * Hash all files in a directory recursively.
 */
export async function hashDirectory(dir: string, algorithm: Algorithm): Promise<FileHash[]> {
  const absDir = path.resolve(dir);
  const files = walkDir(absDir, absDir);
  const results: FileHash[] = [];

  for (const file of files) {
    const fullPath = path.join(absDir, file);
    const hash = await hashFile(fullPath, algorithm);
    results.push({ file, hash });
  }

  return results;
}
