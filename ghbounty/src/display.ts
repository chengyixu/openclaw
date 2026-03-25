/**
 * display.ts — Table output formatting for bounty data.
 */

import type { BountyIssue } from "./scanner.js";

interface Column {
  header: string;
  key: string;
  width: number;
  align?: "left" | "right" | "center";
  formatter?: (value: any, row: BountyIssue) => string;
}

const COLUMNS: Column[] = [
  {
    header: "Amount",
    key: "amountFormatted",
    width: 10,
    align: "right",
    formatter: (v) => colorAmount(v),
  },
  {
    header: "Repository",
    key: "repo",
    width: 30,
    formatter: (v) => truncate(v, 30),
  },
  {
    header: "Title",
    key: "title",
    width: 45,
    formatter: (v) => truncate(v, 45),
  },
  {
    header: "Lang",
    key: "language",
    width: 12,
    formatter: (v) => v || "—",
  },
  {
    header: "Comments",
    key: "comments",
    width: 8,
    align: "right",
  },
  {
    header: "Updated",
    key: "updatedAt",
    width: 12,
    formatter: (v) => formatRelativeDate(v),
  },
];

// ANSI color codes
const COLORS = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  cyan: "\x1b[36m",
  white: "\x1b[37m",
  bgGreen: "\x1b[42m",
  red: "\x1b[31m",
  magenta: "\x1b[35m",
  underline: "\x1b[4m",
};

function c(color: keyof typeof COLORS, text: string): string {
  return `${COLORS[color]}${text}${COLORS.reset}`;
}

function colorAmount(amount: string): string {
  if (amount === "TBD") return c("dim", amount);
  const num = parseInt(amount.replace(/[$,]/g, ""));
  if (num >= 1000) return c("green", c("bold", amount));
  if (num >= 500) return c("green", amount);
  if (num >= 100) return c("yellow", amount);
  return amount;
}

function truncate(str: string, maxLen: number): string {
  if (!str) return "";
  if (str.length <= maxLen) return str;
  return str.slice(0, maxLen - 1) + "\u2026";
}

function formatRelativeDate(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return "just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}w ago`;
  if (diffDays < 365) return `${Math.floor(diffDays / 30)}mo ago`;
  return `${Math.floor(diffDays / 365)}y ago`;
}

function pad(str: string, width: number, align: string = "left"): string {
  // Strip ANSI codes for length calculation
  const stripped = str.replace(/\x1b\[[0-9;]*m/g, "");
  const diff = width - stripped.length;
  if (diff <= 0) return str;

  if (align === "right") return " ".repeat(diff) + str;
  if (align === "center") {
    const left = Math.floor(diff / 2);
    return " ".repeat(left) + str + " ".repeat(diff - left);
  }
  return str + " ".repeat(diff);
}

/**
 * Render a table of bounties.
 */
export function renderTable(bounties: BountyIssue[]): string {
  const lines: string[] = [];
  const sep = "  ";

  // Header
  const headerLine = COLUMNS.map((col) =>
    c("bold", pad(col.header, col.width, col.align))
  ).join(sep);
  lines.push(headerLine);

  // Separator
  const separatorLine = COLUMNS.map((col) => "\u2500".repeat(col.width)).join(sep);
  lines.push(c("dim", separatorLine));

  // Rows
  for (const bounty of bounties) {
    const cells = COLUMNS.map((col) => {
      let value = (bounty as any)[col.key];
      if (col.formatter) {
        value = col.formatter(value, bounty);
      } else {
        value = String(value ?? "");
      }
      return pad(value, col.width, col.align);
    });
    lines.push(cells.join(sep));
  }

  return lines.join("\n");
}

/**
 * Render a summary header.
 */
export function renderSummary(
  bounties: BountyIssue[],
  elapsed: number
): string {
  const totalBounties = bounties.length;
  const withAmount = bounties.filter((b) => b.amount !== null);
  const totalValue = withAmount.reduce((sum, b) => sum + (b.amount || 0), 0);
  const avgValue =
    withAmount.length > 0 ? Math.round(totalValue / withAmount.length) : 0;
  const topAmount = withAmount.length > 0 ? withAmount[0].amount! : 0;

  const lines = [
    "",
    c("bold", c("cyan", "  ghbounty") + " — GitHub Bounty Scanner"),
    c("dim", `  Scanned in ${(elapsed / 1000).toFixed(1)}s`),
    "",
    `  ${c("bold", String(totalBounties))} bounties found  |  ` +
      `Total: ${c("green", c("bold", "$" + totalValue.toLocaleString()))}  |  ` +
      `Avg: ${c("yellow", "$" + avgValue.toLocaleString())}  |  ` +
      `Top: ${c("green", c("bold", "$" + topAmount.toLocaleString()))}`,
    "",
  ];

  return lines.join("\n");
}

/**
 * Render a detailed view of a single bounty.
 */
export function renderBountyDetail(bounty: BountyIssue): string {
  const lines = [
    "",
    c("bold", `  ${bounty.title}`),
    `  ${c("dim", bounty.repo)} #${bounty.id}`,
    "",
    `  Amount:   ${colorAmount(bounty.amountFormatted)}`,
    `  Author:   ${bounty.author}`,
    `  Language: ${bounty.language || "Unknown"}`,
    `  Labels:   ${bounty.labels.join(", ") || "none"}`,
    `  Comments: ${bounty.comments}`,
    `  Updated:  ${formatRelativeDate(bounty.updatedAt)}`,
    `  URL:      ${c("underline", c("cyan", bounty.url))}`,
    "",
  ];
  return lines.join("\n");
}

/**
 * Render stats dashboard.
 */
export function renderStats(stats: {
  totalScans: number;
  totalBountiesFound: number;
  totalValueTracked: number;
  topLanguages: { lang: string; count: number }[];
  topRepos: { repo: string; count: number }[];
  lastScanAt: string | null;
}): string {
  const lines = [
    "",
    c("bold", c("cyan", "  ghbounty") + " — Your Bounty Hunting Stats"),
    "",
    `  Total scans:       ${c("bold", String(stats.totalScans))}`,
    `  Bounties found:    ${c("bold", String(stats.totalBountiesFound))}`,
    `  Value tracked:     ${c("green", c("bold", "$" + stats.totalValueTracked.toLocaleString()))}`,
    `  Last scan:         ${stats.lastScanAt ? formatRelativeDate(stats.lastScanAt) : "never"}`,
    "",
  ];

  if (stats.topLanguages.length > 0) {
    lines.push(c("bold", "  Top Languages:"));
    for (const { lang, count } of stats.topLanguages.slice(0, 5)) {
      const bar = "\u2588".repeat(Math.min(count, 20));
      lines.push(`    ${pad(lang, 15)} ${c("cyan", bar)} ${count}`);
    }
    lines.push("");
  }

  if (stats.topRepos.length > 0) {
    lines.push(c("bold", "  Top Repositories:"));
    for (const { repo, count } of stats.topRepos.slice(0, 5)) {
      lines.push(`    ${pad(truncate(repo, 35), 37)} ${c("yellow", String(count))} bounties`);
    }
    lines.push("");
  }

  return lines.join("\n");
}

/**
 * Render a spinner frame for loading states.
 */
const SPINNER_FRAMES = ["\u280B", "\u2819", "\u2839", "\u2838", "\u283C", "\u2834", "\u2826", "\u2827", "\u2807", "\u280F"];

export function getSpinnerFrame(tick: number): string {
  return SPINNER_FRAMES[tick % SPINNER_FRAMES.length];
}

/**
 * Render a "no results" message.
 */
export function renderNoResults(options?: { language?: string; minAmount?: number }): string {
  const lines = [
    "",
    c("yellow", "  No bounties found matching your criteria."),
    "",
  ];

  if (options?.language || options?.minAmount) {
    lines.push(c("dim", "  Active filters:"));
    if (options.language) {
      lines.push(c("dim", `    Language: ${options.language}`));
    }
    if (options.minAmount) {
      lines.push(c("dim", `    Min amount: $${options.minAmount}`));
    }
    lines.push("");
    lines.push(c("dim", "  Try broadening your search criteria."));
    lines.push("");
  }

  lines.push(c("dim", "  Tips:"));
  lines.push(c("dim", "    - Set GITHUB_TOKEN for higher API rate limits"));
  lines.push(c("dim", "    - Try: ghbounty scan --deep for broader search"));
  lines.push("");

  return lines.join("\n");
}
