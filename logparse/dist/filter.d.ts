/**
 * Filtering engine — date range, level, regex search
 */
import { ParsedLogEntry, LogLevel } from './parser';
export interface FilterOptions {
    from?: Date;
    to?: Date;
    level?: LogLevel;
    levels?: LogLevel[];
    regex?: RegExp;
    ip?: string;
    method?: string;
    status?: number;
    statusRange?: [number, number];
    path?: string;
    invert?: boolean;
}
export declare function matchesFilter(entry: ParsedLogEntry, options: FilterOptions): boolean;
export declare function filterEntries(entries: ParsedLogEntry[], options: FilterOptions): ParsedLogEntry[];
export declare function parseDate(dateStr: string): Date;
//# sourceMappingURL=filter.d.ts.map