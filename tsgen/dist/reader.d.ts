/**
 * Input reader: handles files, URLs, stdin, and glob patterns.
 */
export interface ReadResult {
    source: string;
    data: unknown;
}
/**
 * Check if a string is a URL.
 */
export declare function isUrl(input: string): boolean;
/**
 * Read JSON from a file path.
 */
export declare function readJsonFile(filePath: string): ReadResult;
/**
 * Read JSON from a URL using dynamic import of node-fetch.
 */
export declare function readJsonUrl(url: string): Promise<ReadResult>;
/**
 * Read JSON from stdin (non-blocking check).
 */
export declare function readStdin(): Promise<ReadResult | null>;
/**
 * Expand glob patterns in file arguments.
 * Simple implementation: the shell usually expands globs, but we handle
 * the case where it doesn't (e.g., Windows or quoted globs).
 */
export declare function expandGlobs(patterns: string[]): string[];
//# sourceMappingURL=reader.d.ts.map