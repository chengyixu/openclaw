import { CommitInfo, FileChurn } from './git';
import { AuthorStats, ActivityStats } from './stats';
export interface JsonHeatmapEntry {
    date: string;
    count: number;
}
export declare function formatHeatmapJson(commits: CommitInfo[]): string;
export declare function formatAuthorsJson(authors: AuthorStats[]): string;
export declare function formatActivityJson(stats: ActivityStats): string;
export declare function formatChurnJson(files: FileChurn[]): string;
export declare function formatWordsJson(commits: CommitInfo[]): string;
export declare function formatCompareJson(rangeSpec: string, commits: CommitInfo[]): string;
//# sourceMappingURL=output.d.ts.map