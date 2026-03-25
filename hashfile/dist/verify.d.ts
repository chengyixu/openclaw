import { Algorithm } from './hasher';
export interface VerifyResult {
    file: string;
    status: 'pass' | 'fail' | 'error';
    expected?: string;
    actual?: string;
    error?: string;
}
/**
 * Verify files against a checksum file.
 */
export declare function verify(checksumFile: string): Promise<VerifyResult[]>;
/**
 * Generate a checksum file for a directory.
 * Output format: <hash>  <relative-path>
 */
export declare function generateChecksums(dir: string, algo: Algorithm): Promise<string>;
//# sourceMappingURL=verify.d.ts.map