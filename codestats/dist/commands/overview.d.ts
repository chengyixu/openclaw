export interface OverviewResult {
    totalFiles: number;
    totalLines: number;
    totalCodeLines: number;
    totalBlankLines: number;
    totalCommentLines: number;
    totalSize: number;
    languages: {
        name: string;
        files: number;
        lines: number;
        codeLines: number;
        blankLines: number;
        commentLines: number;
        percentage: number;
    }[];
}
export declare function computeOverview(dir: string, excludes: string[], filterLang?: string): OverviewResult;
export declare function printOverview(result: OverviewResult): void;
//# sourceMappingURL=overview.d.ts.map