/**
 * display.ts — Table output formatting for bounty data.
 */
import type { BountyIssue } from "./scanner.js";
/**
 * Render a table of bounties.
 */
export declare function renderTable(bounties: BountyIssue[]): string;
/**
 * Render a summary header.
 */
export declare function renderSummary(bounties: BountyIssue[], elapsed: number): string;
/**
 * Render a detailed view of a single bounty.
 */
export declare function renderBountyDetail(bounty: BountyIssue): string;
/**
 * Render stats dashboard.
 */
export declare function renderStats(stats: {
    totalScans: number;
    totalBountiesFound: number;
    totalValueTracked: number;
    topLanguages: {
        lang: string;
        count: number;
    }[];
    topRepos: {
        repo: string;
        count: number;
    }[];
    lastScanAt: string | null;
}): string;
export declare function getSpinnerFrame(tick: number): string;
/**
 * Render a "no results" message.
 */
export declare function renderNoResults(options?: {
    language?: string;
    minAmount?: number;
}): string;
//# sourceMappingURL=display.d.ts.map