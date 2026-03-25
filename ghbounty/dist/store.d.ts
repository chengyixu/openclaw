/**
 * store.ts — Persistent storage for stats and watch state.
 */
interface StatsData {
    totalScans: number;
    totalBountiesFound: number;
    totalValueTracked: number;
    languageCounts: Record<string, number>;
    repoCounts: Record<string, number>;
    lastScanAt: string | null;
}
/**
 * Load stats from disk.
 */
export declare function loadStats(): StatsData;
/**
 * Save stats to disk.
 */
export declare function saveStats(stats: StatsData): void;
/**
 * Record a scan result in stats.
 */
export declare function recordScan(bountyCount: number, totalValue: number, languages: (string | null)[], repos: string[]): void;
/**
 * Get formatted stats for display.
 */
export declare function getFormattedStats(): {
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
};
/**
 * Load the set of previously seen bounty URLs.
 */
export declare function loadSeenBounties(): Set<string>;
/**
 * Save the set of seen bounty URLs.
 */
export declare function saveSeenBounties(seen: Set<string>): void;
/**
 * Reset all stats.
 */
export declare function resetStats(): void;
export {};
//# sourceMappingURL=store.d.ts.map