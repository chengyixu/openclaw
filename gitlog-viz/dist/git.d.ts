export interface CommitInfo {
    hash: string;
    shortHash: string;
    author: string;
    email: string;
    date: string;
    timestamp: number;
    subject: string;
    body: string;
    refs: string;
    parents: string;
}
export interface FileChange {
    file: string;
    additions: number;
    deletions: number;
    total: number;
}
export interface BranchInfo {
    name: string;
    current: boolean;
    lastCommit: string;
    lastCommitDate: string;
    upstream: string;
}
export declare function getLog(opts?: {
    since?: string;
    until?: string;
    maxCount?: number;
    search?: string;
}): CommitInfo[];
export declare function getLogGraph(opts?: {
    since?: string;
    until?: string;
    maxCount?: number;
}): string;
export declare function getFileChanges(opts?: {
    since?: string;
    until?: string;
}): FileChange[];
export declare function getBranches(): BranchInfo[];
export declare function getBranchGraph(): string;
export declare function getTotalCommitCount(): number;
export declare function getFirstCommitDate(): string;
export declare function getCurrentBranch(): string;
//# sourceMappingURL=git.d.ts.map