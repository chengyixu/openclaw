import { spawn, SpawnOptions } from 'child_process';
export declare const c: {
    reset: string;
    bold: string;
    dim: string;
    red: string;
    green: string;
    yellow: string;
    blue: string;
    magenta: string;
    cyan: string;
    white: string;
    gray: string;
    bgRed: string;
    bgGreen: string;
    bgYellow: string;
    bgBlue: string;
};
export declare function bold(s: string): string;
export declare function dim(s: string): string;
export declare function color(col: string, s: string): string;
/**
 * Run a docker command synchronously and return stdout
 */
export declare function dockerExec(args: string): string;
/**
 * Spawn a docker command with streaming output
 */
export declare function dockerSpawn(args: string[], opts?: SpawnOptions): ReturnType<typeof spawn>;
/**
 * Format bytes to human-readable
 */
export declare function formatBytes(bytes: number): string;
/**
 * Parse Docker size strings like "1.5GB", "200MB", "50kB"
 */
export declare function parseDockerSize(sizeStr: string): number;
/**
 * Print a simple table with column alignment
 */
export declare function printTable(headers: string[], rows: string[][], colColors?: string[]): void;
/**
 * Print a section header
 */
export declare function header(text: string): void;
/**
 * Print a success message
 */
export declare function success(text: string): void;
/**
 * Print a warning
 */
export declare function warn(text: string): void;
/**
 * Print an error
 */
export declare function error(text: string): void;
/**
 * Parse --flag=value or --flag value arguments
 */
export declare function parseFlag(args: string[], flag: string, defaultVal?: string): string | undefined;
export declare function hasFlag(args: string[], flag: string): boolean;
//# sourceMappingURL=utils.d.ts.map