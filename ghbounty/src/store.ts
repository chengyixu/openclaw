/**
 * store.ts — Persistent storage for stats and watch state.
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

const DATA_DIR = join(homedir(), ".ghbounty");
const STATS_FILE = join(DATA_DIR, "stats.json");
const SEEN_FILE = join(DATA_DIR, "seen.json");

interface StatsData {
  totalScans: number;
  totalBountiesFound: number;
  totalValueTracked: number;
  languageCounts: Record<string, number>;
  repoCounts: Record<string, number>;
  lastScanAt: string | null;
}

function ensureDir(): void {
  if (!existsSync(DATA_DIR)) {
    mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readJSON<T>(filepath: string, fallback: T): T {
  try {
    const data = readFileSync(filepath, "utf-8");
    return JSON.parse(data) as T;
  } catch {
    return fallback;
  }
}

function writeJSON(filepath: string, data: any): void {
  ensureDir();
  writeFileSync(filepath, JSON.stringify(data, null, 2), "utf-8");
}

const DEFAULT_STATS: StatsData = {
  totalScans: 0,
  totalBountiesFound: 0,
  totalValueTracked: 0,
  languageCounts: {},
  repoCounts: {},
  lastScanAt: null,
};

/**
 * Load stats from disk.
 */
export function loadStats(): StatsData {
  return readJSON(STATS_FILE, { ...DEFAULT_STATS });
}

/**
 * Save stats to disk.
 */
export function saveStats(stats: StatsData): void {
  writeJSON(STATS_FILE, stats);
}

/**
 * Record a scan result in stats.
 */
export function recordScan(
  bountyCount: number,
  totalValue: number,
  languages: (string | null)[],
  repos: string[]
): void {
  const stats = loadStats();

  stats.totalScans++;
  stats.totalBountiesFound += bountyCount;
  stats.totalValueTracked += totalValue;
  stats.lastScanAt = new Date().toISOString();

  for (const lang of languages) {
    if (lang) {
      stats.languageCounts[lang] = (stats.languageCounts[lang] || 0) + 1;
    }
  }

  for (const repo of repos) {
    stats.repoCounts[repo] = (stats.repoCounts[repo] || 0) + 1;
  }

  saveStats(stats);
}

/**
 * Get formatted stats for display.
 */
export function getFormattedStats() {
  const stats = loadStats();

  const topLanguages = Object.entries(stats.languageCounts)
    .map(([lang, count]) => ({ lang, count }))
    .sort((a, b) => b.count - a.count);

  const topRepos = Object.entries(stats.repoCounts)
    .map(([repo, count]) => ({ repo, count }))
    .sort((a, b) => b.count - a.count);

  return {
    totalScans: stats.totalScans,
    totalBountiesFound: stats.totalBountiesFound,
    totalValueTracked: stats.totalValueTracked,
    topLanguages,
    topRepos,
    lastScanAt: stats.lastScanAt,
  };
}

/**
 * Load the set of previously seen bounty URLs.
 */
export function loadSeenBounties(): Set<string> {
  const data = readJSON<string[]>(SEEN_FILE, []);
  return new Set(data);
}

/**
 * Save the set of seen bounty URLs.
 */
export function saveSeenBounties(seen: Set<string>): void {
  writeJSON(SEEN_FILE, Array.from(seen));
}

/**
 * Reset all stats.
 */
export function resetStats(): void {
  saveStats({ ...DEFAULT_STATS });
  saveSeenBounties(new Set());
}
