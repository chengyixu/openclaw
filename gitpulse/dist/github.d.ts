export interface GitHubRepo {
    full_name: string;
    name: string;
    owner: {
        login: string;
    };
    description: string | null;
    stargazers_count: number;
    forks_count: number;
    open_issues_count: number;
    archived: boolean;
    disabled: boolean;
    pushed_at: string;
    created_at: string;
    updated_at: string;
    default_branch: string;
    license: {
        spdx_id: string;
    } | null;
    topics: string[];
    subscribers_count: number;
    has_issues: boolean;
}
export interface GitHubCommit {
    sha: string;
    commit: {
        author: {
            name: string;
            date: string;
        };
        message: string;
    };
    author: {
        login: string;
    } | null;
}
export interface GitHubIssue {
    number: number;
    state: string;
    pull_request?: unknown;
    created_at: string;
    closed_at: string | null;
    comments: number;
    user: {
        login: string;
    } | null;
}
export interface GitHubPR {
    number: number;
    state: string;
    created_at: string;
    closed_at: string | null;
    merged_at: string | null;
    user: {
        login: string;
    } | null;
}
export interface PackageJson {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
}
export declare function fetchRepo(owner: string, repo: string): Promise<GitHubRepo>;
export declare function fetchCommits(owner: string, repo: string, since: string, perPage?: number): Promise<GitHubCommit[]>;
export declare function fetchIssues(owner: string, repo: string, state: string, since: string, perPage?: number): Promise<GitHubIssue[]>;
export declare function fetchPRs(owner: string, repo: string, state: string, perPage?: number): Promise<GitHubPR[]>;
export declare function fetchPackageJson(owner: string, repo: string, branch: string): Promise<PackageJson | null>;
export declare function fetchContributors(owner: string, repo: string, perPage?: number): Promise<Array<{
    login: string;
    contributions: number;
}>>;
//# sourceMappingURL=github.d.ts.map