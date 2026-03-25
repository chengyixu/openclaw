export interface DiffEntry {
    type: 'added' | 'removed' | 'changed';
    path: string;
    description: string;
    oldValue?: any;
    newValue?: any;
    breaking: boolean;
}
export interface DiffResult {
    entries: DiffEntry[];
    breakingChanges: DiffEntry[];
    nonBreaking: DiffEntry[];
    summary: string;
}
export declare function diffSpecs(oldPath: string, newPath: string): DiffResult;
//# sourceMappingURL=differ.d.ts.map