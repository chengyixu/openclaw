export declare function git(args: string): string;
export declare function gitSafe(args: string): string | null;
export declare function getCurrentBranch(): string;
export declare function isGitRepo(): boolean;
export interface StashEntry {
    index: number;
    ref: string;
    branch: string;
    message: string;
    date: string;
    hash: string;
}
export declare function parseStashList(): StashEntry[];
//# sourceMappingURL=git.d.ts.map