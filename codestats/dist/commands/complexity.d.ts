export interface FileComplexity {
    filePath: string;
    relativePath: string;
    language: string;
    complexity: number;
    functions: {
        name: string;
        complexity: number;
        line: number;
    }[];
}
export declare function analyzeComplexity(dir: string, excludes: string[]): FileComplexity[];
export declare function printComplexity(results: FileComplexity[], limit?: number): void;
//# sourceMappingURL=complexity.d.ts.map