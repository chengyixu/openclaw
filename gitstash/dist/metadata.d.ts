export interface StashMeta {
    name: string;
    hash: string;
    branch: string;
    createdAt: string;
    starred: boolean;
    repoPath: string;
}
export interface MetaStore {
    stashes: StashMeta[];
}
export declare function loadMeta(): MetaStore;
export declare function saveMeta(store: MetaStore): void;
export declare function addStashMeta(name: string, hash: string, branch: string, repoPath: string): void;
export declare function findByName(name: string, repoPath: string): StashMeta | undefined;
export declare function searchByName(query: string, repoPath: string): StashMeta[];
export declare function removeByName(name: string, repoPath: string): boolean;
export declare function toggleStar(name: string, repoPath: string): boolean;
export declare function getStarred(repoPath: string): StashMeta[];
export declare function cleanOlderThan(days: number, repoPath: string): string[];
export declare function getAllForRepo(repoPath: string): StashMeta[];
//# sourceMappingURL=metadata.d.ts.map