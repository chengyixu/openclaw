/**
 * JSON structural diff engine.
 * Deep comparison with path notation, ignore paths, sort-keys support,
 * and streaming-friendly architecture.
 */
export type ChangeType = 'added' | 'removed' | 'changed' | 'type_changed';
export interface Change {
    path: string;
    type: ChangeType;
    oldValue?: unknown;
    newValue?: unknown;
    oldType?: string;
    newType?: string;
}
export interface DiffOptions {
    ignorePaths?: string[];
    sortKeys?: boolean;
}
export interface DiffSummary {
    added: number;
    removed: number;
    changed: number;
    typeChanged: number;
    total: number;
}
/**
 * Produce a list of structural changes between two JSON values.
 */
export declare function diff(a: unknown, b: unknown, options?: DiffOptions): Change[];
export declare function summarize(changes: Change[]): DiffSummary;
/**
 * Diff two JSONL (newline-delimited JSON) strings line by line.
 * Returns an array of per-line results.
 */
export declare function diffJsonl(contentA: string, contentB: string, options?: DiffOptions): {
    line: number;
    changes: Change[];
}[];
