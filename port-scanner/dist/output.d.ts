import { ScanResult } from './scanner';
import { ProcessInfo } from './process';
export interface OutputOptions {
    showClosed?: boolean;
    showHeaders?: boolean;
    json?: boolean;
}
/**
 * Format scan results as a pretty table
 */
export declare function formatResults(results: ScanResult[], processMap: Map<number, ProcessInfo>, options?: OutputOptions): string;
/**
 * Show a progress indicator
 */
export declare function showProgress(current: number, total: number, open: number): void;
/**
 * Clear the progress line
 */
export declare function clearProgress(): void;
/**
 * Print the banner
 */
export declare function printBanner(): void;
/**
 * Print usage/help
 */
export declare function printHelp(): void;
//# sourceMappingURL=output.d.ts.map