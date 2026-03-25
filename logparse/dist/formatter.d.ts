/**
 * Output formatters — colorized, JSON, CSV
 */
import { ParsedLogEntry, LogLevel } from './parser';
export type OutputFormat = 'text' | 'json' | 'csv' | 'jsonl';
export declare function colorizeLevel(level: LogLevel | undefined, chalk: typeof import('chalk')): string;
export declare function colorizeLine(entry: ParsedLogEntry, chalk: typeof import('chalk')): string;
export declare function formatAsJSON(entries: ParsedLogEntry[]): string;
export declare function formatAsJSONL(entries: ParsedLogEntry[]): string;
export declare function formatAsCSV(entries: ParsedLogEntry[]): string;
//# sourceMappingURL=formatter.d.ts.map