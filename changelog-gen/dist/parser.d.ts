import { ParsedCommit, GroupedCommits } from './types';
export declare function getLatestTag(cwd: string): string | null;
export declare function getAllTags(cwd: string): string[];
export declare function getRepoName(cwd: string): string;
export declare function resolveRange(range: string | null, unreleased: boolean, cwd: string): string;
export declare function parseGitLog(range: string, cwd: string): ParsedCommit[];
export declare function groupCommits(commits: ParsedCommit[]): GroupedCommits[];
//# sourceMappingURL=parser.d.ts.map