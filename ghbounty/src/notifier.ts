/**
 * notifier.ts — macOS desktop notifications via osascript.
 */

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { BountyIssue } from "./scanner.js";

const execFileAsync = promisify(execFile);

/**
 * Send a macOS desktop notification.
 */
export async function notify(
  title: string,
  message: string,
  subtitle?: string
): Promise<void> {
  if (process.platform !== "darwin") {
    // Fallback: just print to console on non-macOS
    console.log(`\n🔔 ${title}${subtitle ? ` — ${subtitle}` : ""}`);
    console.log(`   ${message}\n`);
    return;
  }

  const parts = [`display notification "${escapeQuotes(message)}"`];
  parts.push(`with title "${escapeQuotes(title)}"`);
  if (subtitle) {
    parts.push(`subtitle "${escapeQuotes(subtitle)}"`);
  }
  parts.push('sound name "Glass"');

  const script = parts.join(" ");

  try {
    await execFileAsync("osascript", ["-e", script]);
  } catch {
    // Fallback to console if osascript fails
    console.log(`\n[notification] ${title}: ${message}\n`);
  }
}

/**
 * Notify about a new bounty found.
 */
export async function notifyNewBounty(bounty: BountyIssue): Promise<void> {
  const amount = bounty.amountFormatted;
  const title = "ghbounty — New Bounty Found!";
  const subtitle = `${amount} — ${bounty.repo}`;
  const message = truncate(bounty.title, 100);

  await notify(title, message, subtitle);
}

/**
 * Notify about multiple new bounties.
 */
export async function notifyBatchBounties(
  bounties: BountyIssue[]
): Promise<void> {
  if (bounties.length === 0) return;

  if (bounties.length === 1) {
    await notifyNewBounty(bounties[0]);
    return;
  }

  const totalValue = bounties.reduce((sum, b) => sum + (b.amount || 0), 0);
  const title = "ghbounty — New Bounties Found!";
  const subtitle = `${bounties.length} bounties worth $${totalValue.toLocaleString()}+`;
  const topBounty = bounties[0];
  const message = `Top: ${topBounty.amountFormatted} — ${truncate(topBounty.title, 80)}`;

  await notify(title, message, subtitle);
}

/**
 * Notify about a scan completion.
 */
export async function notifyScanComplete(
  count: number,
  totalValue: number
): Promise<void> {
  const title = "ghbounty — Scan Complete";
  const message = `Found ${count} bounties worth $${totalValue.toLocaleString()}+`;
  await notify(title, message);
}

function escapeQuotes(str: string): string {
  return str.replace(/"/g, '\\"').replace(/\\/g, "\\\\");
}

function truncate(str: string, maxLen: number): string {
  if (str.length <= maxLen) return str;
  return str.slice(0, maxLen - 3) + "...";
}
