/**
 * scanner.ts — Uses GitHub API (via native fetch) to search for bounty-labeled issues.
 */
export interface BountyIssue {
    id: number;
    title: string;
    url: string;
    repo: string;
    author: string;
    labels: string[];
    amount: number | null;
    amountFormatted: string;
    createdAt: string;
    updatedAt: string;
    comments: number;
    state: string;
    language: string | null;
    body: string | null;
}
export interface ScanOptions {
    minAmount?: number;
    maxAmount?: number;
    language?: string;
    sort?: "created" | "updated" | "comments";
    order?: "asc" | "desc";
    limit?: number;
    query?: string;
}
/**
 * Scan GitHub for bounty issues.
 */
export declare function scanBounties(options?: ScanOptions): Promise<BountyIssue[]>;
/**
 * Get rate limit information.
 */
export declare function getRateLimit(): Promise<{
    remaining: number;
    limit: number;
    resetAt: Date;
}>;
/**
 * Scan with multiple search strategies to find more bounties.
 */
export declare function deepScan(options?: ScanOptions): Promise<BountyIssue[]>;
//# sourceMappingURL=scanner.d.ts.map