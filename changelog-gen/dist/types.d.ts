export type CommitType = 'feat' | 'fix' | 'docs' | 'style' | 'refactor' | 'perf' | 'test' | 'build' | 'ci' | 'chore' | 'revert' | 'other';
export interface ParsedCommit {
    hash: string;
    shortHash: string;
    author: string;
    email: string;
    date: string;
    isoDate: string;
    type: CommitType;
    scope: string | null;
    subject: string;
    body: string;
    breaking: boolean;
    raw: string;
}
export interface GroupedCommits {
    type: CommitType;
    label: string;
    emoji: string;
    commits: ParsedCommit[];
}
export type OutputFormat = 'markdown' | 'json' | 'plain';
export interface ChangelogOptions {
    range: string | null;
    format: OutputFormat;
    unreleased: boolean;
    write: boolean;
    outputFile: string;
    cwd: string;
    includeBody: boolean;
    noColor: boolean;
}
export declare const COMMIT_TYPE_META: Record<CommitType, {
    label: string;
    emoji: string;
    order: number;
}>;
//# sourceMappingURL=types.d.ts.map