import { CommitInfo, FileChange, BranchInfo } from './git';
export type OutputFormat = 'table' | 'json' | 'oneline';
export declare function formatCommitPretty(commit: CommitInfo): string;
export declare function formatCommitOneline(commit: CommitInfo): string;
export declare function formatCommitJSON(commits: CommitInfo[]): string;
export declare function formatFileChangesTable(files: FileChange[], limit?: number): string;
export declare function formatFileChangesJSON(files: FileChange[]): string;
export declare function formatBranchesTable(branches: BranchInfo[]): string;
export declare function formatBranchesJSON(branches: BranchInfo[]): string;
//# sourceMappingURL=formatters.d.ts.map