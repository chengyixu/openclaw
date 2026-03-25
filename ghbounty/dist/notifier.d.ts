/**
 * notifier.ts — macOS desktop notifications via osascript.
 */
import type { BountyIssue } from "./scanner.js";
/**
 * Send a macOS desktop notification.
 */
export declare function notify(title: string, message: string, subtitle?: string): Promise<void>;
/**
 * Notify about a new bounty found.
 */
export declare function notifyNewBounty(bounty: BountyIssue): Promise<void>;
/**
 * Notify about multiple new bounties.
 */
export declare function notifyBatchBounties(bounties: BountyIssue[]): Promise<void>;
/**
 * Notify about a scan completion.
 */
export declare function notifyScanComplete(count: number, totalValue: number): Promise<void>;
//# sourceMappingURL=notifier.d.ts.map