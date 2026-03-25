/**
 * Output formatters for JSON diff results.
 * Supports: pretty (colored text), JSON, compact, JSON Patch (RFC 6902), unified diff.
 */
import { Change, DiffSummary } from './differ.js';
export interface FormatOptions {
    noColor?: boolean;
    verbose?: boolean;
    changesOnly?: boolean;
}
/**
 * Pretty text output with color coding:
 *   green  = added
 *   red    = removed
 *   yellow = changed
 *   magenta = type changed
 */
export declare function formatPretty(changes: Change[], summary: DiffSummary, opts?: FormatOptions): string;
/**
 * JSON output of raw changes array.
 */
export declare function formatJSON(changes: Change[]): string;
/**
 * Compact single-line-per-change output.
 */
export declare function formatCompact(changes: Change[]): string;
/**
 * Unified diff output (like git diff) showing JSON lines with +/- markers.
 */
export declare function formatUnified(a: unknown, b: unknown, fileA?: string, fileB?: string, opts?: FormatOptions): string;
/**
 * Format JSONL diff results with pretty output.
 */
export declare function formatJsonlPretty(results: {
    line: number;
    changes: Change[];
}[], opts?: FormatOptions): string;
