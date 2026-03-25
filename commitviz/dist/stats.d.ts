import { CommitInfo, FileChurn } from './git';
export interface AuthorStats {
    name: string;
    email: string;
    commits: number;
    insertions: number;
    deletions: number;
    filesChanged: number;
    firstCommit: Date;
    lastCommit: Date;
}
export interface ActivityStats {
    hourly: number[];
    daily: number[];
    hourlyPeak: number;
    dailyPeak: number;
}
export declare function getAuthorStats(commits: CommitInfo[]): AuthorStats[];
export declare function getActivityStats(commits: CommitInfo[]): ActivityStats;
export declare function renderAuthorsTable(authors: AuthorStats[]): string;
export declare function renderActivity(stats: ActivityStats): string;
export declare function renderChurn(files: FileChurn[], limit?: number): string;
export declare function renderWordCloud(commits: CommitInfo[], limit?: number): string;
export declare function renderCompare(rangeSpec: string, commits: CommitInfo[]): string;
//# sourceMappingURL=stats.d.ts.map