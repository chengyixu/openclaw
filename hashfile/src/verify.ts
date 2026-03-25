import * as fs from 'fs';
import * as path from 'path';
import { hashFile, Algorithm, SUPPORTED_ALGORITHMS } from './hasher';
import { hashDirectory } from './directory';

export interface VerifyResult {
  file: string;
  status: 'pass' | 'fail' | 'error';
  expected?: string;
  actual?: string;
  error?: string;
}

/**
 * Detect the algorithm from hash length.
 */
function detectAlgorithm(hash: string): Algorithm {
  switch (hash.length) {
    case 32: return 'md5';
    case 40: return 'sha1';
    case 64: return 'sha256';
    case 128: return 'sha512';
    default: return 'sha256'; // fallback
  }
}

/**
 * Parse a checksum file. Supports formats:
 *   <hash>  <filename>
 *   <hash> <filename>
 *   <algorithm>:<hash>  <filename>
 */
function parseChecksumFile(content: string): { hash: string; file: string; algo: Algorithm }[] {
  const lines = content.split('\n').filter(l => l.trim() && !l.startsWith('#'));
  const results: { hash: string; file: string; algo: Algorithm }[] = [];

  for (const line of lines) {
    // Try format: algo:hash  filename
    const algoMatch = line.match(/^(\w+):([a-fA-F0-9]+)\s+(.+)$/);
    if (algoMatch) {
      const algo = algoMatch[1].toLowerCase() as Algorithm;
      results.push({
        algo: SUPPORTED_ALGORITHMS.includes(algo) ? algo : 'sha256',
        hash: algoMatch[2].toLowerCase(),
        file: algoMatch[3].trim(),
      });
      continue;
    }

    // Try format: hash  filename (two spaces) or hash filename (one space)
    const stdMatch = line.match(/^([a-fA-F0-9]+)\s+(.+)$/);
    if (stdMatch) {
      const hash = stdMatch[1].toLowerCase();
      results.push({
        algo: detectAlgorithm(hash),
        hash,
        file: stdMatch[2].trim(),
      });
      continue;
    }
  }

  return results;
}

/**
 * Verify files against a checksum file.
 */
export async function verify(checksumFile: string): Promise<VerifyResult[]> {
  const content = fs.readFileSync(checksumFile, 'utf-8');
  const entries = parseChecksumFile(content);
  const baseDir = path.dirname(path.resolve(checksumFile));
  const results: VerifyResult[] = [];

  for (const entry of entries) {
    const filePath = path.resolve(baseDir, entry.file);

    if (!fs.existsSync(filePath)) {
      results.push({
        file: entry.file,
        status: 'error',
        expected: entry.hash,
        error: 'FILE NOT FOUND',
      });
      continue;
    }

    try {
      const actual = await hashFile(filePath, entry.algo);
      results.push({
        file: entry.file,
        status: actual === entry.hash ? 'pass' : 'fail',
        expected: entry.hash,
        actual,
      });
    } catch (err: any) {
      results.push({
        file: entry.file,
        status: 'error',
        expected: entry.hash,
        error: err.message,
      });
    }
  }

  return results;
}

/**
 * Generate a checksum file for a directory.
 * Output format: <hash>  <relative-path>
 */
export async function generateChecksums(dir: string, algo: Algorithm): Promise<string> {
  const results = await hashDirectory(dir, algo);
  const lines = results.map(r => `${r.hash}  ${r.file}`);
  return lines.join('\n') + '\n';
}
