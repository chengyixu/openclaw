export interface CompareResult {
    range: string;
    totalInsertions: number;
    totalDeletions: number;
    filesChanged: number;
    commits: number;
    fileChanges: {
        file: string;
        language: string;
        insertions: number;
        deletions: number;
        status: string;
    }[];
    languageSummary: {
        language: string;
        insertions: number;
        deletions: number;
        files: number;
    }[];
}
export declare function compareBranches(dir: string, range: string): CompareResult;
export declare function printCompare(result: CompareResult): void;
//# sourceMappingURL=compare.d.ts.map