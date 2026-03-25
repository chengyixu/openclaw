import * as crypto from 'crypto';
import * as fs from 'fs';
import { Readable } from 'stream';

export const SUPPORTED_ALGORITHMS = ['md5', 'sha1', 'sha256', 'sha512'] as const;
export type Algorithm = typeof SUPPORTED_ALGORITHMS[number];

/**
 * Hash a file by path, streaming for memory efficiency.
 */
export function hashFile(filePath: string, algorithm: Algorithm): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash(algorithm);
    const stream = fs.createReadStream(filePath);

    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', (err) => reject(err));
  });
}

/**
 * Hash a readable stream (e.g. stdin).
 */
export function hashStream(stream: Readable, algorithm: Algorithm): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash(algorithm);

    stream.on('data', (chunk: Buffer) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', (err) => reject(err));
  });
}
