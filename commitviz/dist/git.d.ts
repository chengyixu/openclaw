export interface CommitInfo {
    hash: string;
    author: string;
    email: string;
    date: Date;
    message: string;
    filesChanged: number;
    insertions: number;
    deletions: number;
}
export interface FileChurn {
    file: string;
    changes: number;
    insertions: number;
    deletions: number;
    commits: number;
}
export interface GitOptions {
    since?: string;
    until?: string;
    branch?: string;
    cwd?: string;
}
export declare function getCommits(opts?: GitOptions): CommitInfo[];
export declare function getFileChurn(opts?: GitOptions): FileChurn[];
export declare function getBranches(cwd?: string): string[];
export declare function getCompareCommits(rangeSpec: string, opts?: GitOptions): CommitInfo[];
export declare function isGitRepo(cwd?: string): boolean;
//# sourceMappingURL=git.d.ts.map