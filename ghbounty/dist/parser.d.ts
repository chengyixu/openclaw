/**
 * parser.ts — Extracts dollar amounts from issue titles, labels, and bodies.
 */
export interface BountyAmount {
    value: number;
    currency: string;
    source: "title" | "label" | "body";
    raw: string;
}
export interface ParsedBounty {
    amounts: BountyAmount[];
    bestAmount: number | null;
    hasBounty: boolean;
}
/**
 * Parse an issue for bounty amounts.
 */
export declare function parseIssueBounty(title: string, labels: string[], body: string | null): ParsedBounty;
/**
 * Check if labels indicate a bounty issue.
 */
export declare function isBountyLabel(label: string): boolean;
/**
 * Format a dollar amount for display.
 */
export declare function formatAmount(value: number): string;
//# sourceMappingURL=parser.d.ts.map