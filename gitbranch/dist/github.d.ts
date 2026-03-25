export interface GitHubIssue {
    number: number;
    title: string;
    labels: string[];
}
export declare function getIssue(issueNumber: number): GitHubIssue;
export declare function slugify(text: string): string;
export declare function branchNameFromIssue(issue: GitHubIssue): string;
//# sourceMappingURL=github.d.ts.map