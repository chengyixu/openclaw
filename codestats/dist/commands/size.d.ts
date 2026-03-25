export interface FileSizeEntry {
    relativePath: string;
    language: string;
    size: number;
    lines: number;
    codeLines: number;
}
export declare function analyzeSizes(dir: string, excludes: string[]): FileSizeEntry[];
export declare function printSizes(results: FileSizeEntry[], limit?: number): void;
//# sourceMappingURL=size.d.ts.map