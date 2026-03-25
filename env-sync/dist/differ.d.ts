import { EnvFile } from './parser';
export type DiffType = 'missing' | 'extra' | 'changed' | 'same';
export interface DiffEntry {
    key: string;
    type: DiffType;
    sourceValue?: string;
    targetValue?: string;
    sourceLine?: number;
    targetLine?: number;
}
export interface DiffResult {
    sourceFile: string;
    targetFile: string;
    entries: DiffEntry[];
    summary: {
        missing: number;
        extra: number;
        changed: number;
        same: number;
        total: number;
    };
}
/**
 * Compare two env files. "source" is the reference, "target" is checked against it.
 * - missing: in source but not in target
 * - extra: in target but not in source
 * - changed: in both but values differ
 * - same: in both with same value
 */
export declare function diffEnvFiles(source: EnvFile, target: EnvFile): DiffResult;
/**
 * Sync comparison: find shared vars across multiple directories that differ.
 */
export interface SyncResult {
    directories: string[];
    conflicts: SyncConflict[];
    sharedKeys: string[];
}
export interface SyncConflict {
    key: string;
    values: {
        directory: string;
        file: string;
        value: string;
    }[];
}
export declare function syncCompare(envFiles: {
    dir: string;
    file: EnvFile;
}[]): SyncResult;
//# sourceMappingURL=differ.d.ts.map