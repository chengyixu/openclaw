export declare function git(args: string, options?: {
    cwd?: string;
    allowFailure?: boolean;
}): string;
export declare function getDefaultBranch(): string;
export declare function getCurrentBranch(): string;
export interface BranchInfo {
    name: string;
    lastCommitDate: Date;
    lastCommitRelative: string;
    lastAuthor: string;
    isCurrent: boolean;
    isRemote: boolean;
}
export declare function listBranches(includeRemote?: boolean): BranchInfo[];
export declare function getMergedBranches(baseBranch: string): string[];
export declare function deleteBranch(name: string, force?: boolean): void;
export declare function renameBranch(oldName: string, newName: string): void;
export declare function getAheadBehind(branch: string, baseBranch: string): {
    ahead: number;
    behind: number;
};
export declare function getBranchLastCommit(branch: string): {
    hash: string;
    message: string;
    author: string;
    date: string;
};
export declare function createBranch(name: string, startPoint?: string): void;
export declare function switchBranch(name: string): void;
//# sourceMappingURL=git.d.ts.map