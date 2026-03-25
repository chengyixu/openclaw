import { Algorithm } from './hasher';
interface FileHash {
    file: string;
    hash: string;
}
/**
 * Hash all files in a directory recursively.
 */
export declare function hashDirectory(dir: string, algorithm: Algorithm): Promise<FileHash[]>;
export {};
//# sourceMappingURL=directory.d.ts.map