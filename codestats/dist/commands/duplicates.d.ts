export interface DuplicateGroup {
    hash: string;
    lineCount: number;
    block: string;
    occurrences: {
        file: string;
        startLine: number;
    }[];
}
export declare function findDuplicates(dir: string, excludes: string[], minLines?: number): DuplicateGroup[];
export declare function printDuplicates(results: DuplicateGroup[], limit?: number): void;
//# sourceMappingURL=duplicates.d.ts.map