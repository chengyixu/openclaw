/**
 * scanner.ts — Uses GitHub API (via native fetch) to search for bounty-labeled issues.
 */

import { parseIssueBounty, isBountyLabel, formatAmount } from "./parser.js";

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

const GITHUB_API = "https://api.github.com";

function getHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github.v3+json",
    "User-Agent": "ghbounty-cli/1.0.0",
  };

  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  return headers;
}

async function githubFetch(url: string): Promise<any> {
  const response = await fetch(url, { headers: getHeaders() });

  if (!response.ok) {
    if (response.status === 403) {
      const remaining = response.headers.get("x-ratelimit-remaining");
      if (remaining === "0") {
        const resetTime = response.headers.get("x-ratelimit-reset");
        const resetDate = resetTime
          ? new Date(parseInt(resetTime) * 1000)
          : null;
        throw new Error(
          `GitHub API rate limit exceeded. Resets at ${resetDate?.toLocaleTimeString() ?? "unknown"}. Set GITHUB_TOKEN for higher limits.`
        );
      }
    }
    if (response.status === 401) {
      throw new Error(
        "GitHub API authentication failed. Check your GITHUB_TOKEN."
      );
    }
    throw new Error(`GitHub API error: ${response.status} ${response.statusText}`);
  }

  return response.json();
}

/**
 * Build a GitHub search query for bounty issues.
 */
function buildSearchQuery(options: ScanOptions): string {
  const parts: string[] = [];

  // Base: open issues with bounty-related labels
  parts.push("is:issue");
  parts.push("is:open");

  // Custom query or default bounty search
  if (options.query) {
    parts.push(options.query);
  } else {
    // Simple label-based search — GitHub search doesn't handle complex OR well
    parts.push("label:bounty");
  }

  // Language filter
  if (options.language) {
    parts.push(`language:${options.language}`);
  }

  return parts.join(" ");
}

/**
 * Scan GitHub for bounty issues.
 */
export async function scanBounties(
  options: ScanOptions = {}
): Promise<BountyIssue[]> {
  const query = buildSearchQuery(options);
  const sort = options.sort || "updated";
  const order = options.order || "desc";
  const limit = Math.min(options.limit || 30, 100);

  const searchUrl = `${GITHUB_API}/search/issues?q=${encodeURIComponent(query)}&sort=${sort}&order=${order}&per_page=${limit}`;

  const data = await githubFetch(searchUrl);

  if (!data.items || !Array.isArray(data.items)) {
    return [];
  }

  const bounties: BountyIssue[] = [];

  for (const item of data.items) {
    const labels: string[] = (item.labels || []).map(
      (l: any) => l.name || l
    );
    const repoUrl: string = item.repository_url || "";
    const repo = repoUrl.replace(`${GITHUB_API}/repos/`, "");

    const parsed = parseIssueBounty(item.title, labels, item.body);

    const bounty: BountyIssue = {
      id: item.number,
      title: item.title,
      url: item.html_url,
      repo,
      author: item.user?.login || "unknown",
      labels,
      amount: parsed.bestAmount,
      amountFormatted: parsed.bestAmount
        ? formatAmount(parsed.bestAmount)
        : "TBD",
      createdAt: item.created_at,
      updatedAt: item.updated_at,
      comments: item.comments || 0,
      state: item.state,
      language: null, // We'll enrich this if needed
      body: item.body,
    };

    // Apply min/max amount filters
    if (options.minAmount && bounty.amount !== null && bounty.amount < options.minAmount) {
      continue;
    }
    if (options.maxAmount && bounty.amount !== null && bounty.amount > options.maxAmount) {
      continue;
    }

    bounties.push(bounty);
  }

  // Try to enrich with repo language info
  await enrichLanguageInfo(bounties);

  // Sort by amount descending (null amounts go last)
  bounties.sort((a, b) => {
    if (a.amount === null && b.amount === null) return 0;
    if (a.amount === null) return 1;
    if (b.amount === null) return -1;
    return b.amount - a.amount;
  });

  return bounties;
}

/**
 * Enrich bounty issues with repository language information.
 * Uses a cache to avoid redundant API calls.
 */
async function enrichLanguageInfo(bounties: BountyIssue[]): Promise<void> {
  const repoCache = new Map<string, string | null>();
  const uniqueRepos = [...new Set(bounties.map((b) => b.repo))];

  // Fetch repo info for unique repos (in batches to avoid rate limits)
  const batchSize = 5;
  for (let i = 0; i < uniqueRepos.length; i += batchSize) {
    const batch = uniqueRepos.slice(i, i + batchSize);
    const promises = batch.map(async (repo) => {
      try {
        const data = await githubFetch(`${GITHUB_API}/repos/${repo}`);
        repoCache.set(repo, data.language || null);
      } catch {
        repoCache.set(repo, null);
      }
    });
    await Promise.all(promises);
  }

  // Apply language info
  for (const bounty of bounties) {
    bounty.language = repoCache.get(bounty.repo) ?? null;
  }
}

/**
 * Get rate limit information.
 */
export async function getRateLimit(): Promise<{
  remaining: number;
  limit: number;
  resetAt: Date;
}> {
  const data = await githubFetch(`${GITHUB_API}/rate_limit`);
  return {
    remaining: data.resources.search.remaining,
    limit: data.resources.search.limit,
    resetAt: new Date(data.resources.search.reset * 1000),
  };
}

/**
 * Scan with multiple search strategies to find more bounties.
 */
export async function deepScan(options: ScanOptions = {}): Promise<BountyIssue[]> {
  const queries = [
    'label:bounty',
    'label:"bug bounty"',
    'label:reward',
    'label:💰',
    '"bounty" in:title',
    '"reward" in:title',
    '"$" "bounty" in:body',
  ];

  const allBounties = new Map<string, BountyIssue>();

  for (const query of queries) {
    try {
      const results = await scanBounties({ ...options, query, limit: 30 });
      for (const bounty of results) {
        const key = bounty.url;
        if (!allBounties.has(key)) {
          allBounties.set(key, bounty);
        }
      }
    } catch {
      // Continue with next query on failure
    }
  }

  let bounties = Array.from(allBounties.values());

  // Apply filters again on merged results
  if (options.minAmount) {
    bounties = bounties.filter(
      (b) => b.amount === null || b.amount >= options.minAmount!
    );
  }
  if (options.language) {
    bounties = bounties.filter(
      (b) =>
        b.language?.toLowerCase() === options.language!.toLowerCase()
    );
  }

  bounties.sort((a, b) => {
    if (a.amount === null && b.amount === null) return 0;
    if (a.amount === null) return 1;
    if (b.amount === null) return -1;
    return b.amount - a.amount;
  });

  return bounties.slice(0, options.limit || 50);
}
