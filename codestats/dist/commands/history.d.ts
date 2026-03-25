export interface HistoryEntry {
    date: string;
    hash: string;
    insertions: number;
    deletions: number;
    filesChanged: number;
}
export declare function getHistory(dir: string, limit?: number): HistoryEntry[];
export declare function printHistory(results: HistoryEntry[]): void;
//# sourceMappingURL=history.d.ts.map