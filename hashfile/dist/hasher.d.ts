import { Readable } from 'stream';
export declare const SUPPORTED_ALGORITHMS: readonly ["md5", "sha1", "sha256", "sha512"];
export type Algorithm = typeof SUPPORTED_ALGORITHMS[number];
/**
 * Hash a file by path, streaming for memory efficiency.
 */
export declare function hashFile(filePath: string, algorithm: Algorithm): Promise<string>;
/**
 * Hash a readable stream (e.g. stdin).
 */
export declare function hashStream(stream: Readable, algorithm: Algorithm): Promise<string>;
//# sourceMappingURL=hasher.d.ts.map