#!/usr/bin/env node
/**
 * ghbounty — GitHub Bounty Aggregator CLI
 *
 * Find and track bounties across GitHub repositories.
 */
import { Command } from "commander";
import { scanBounties, deepScan } from "./scanner.js";
import { notifyBatchBounties } from "./notifier.js";
import { renderTable, renderSummary, renderNoResults, renderStats, renderBountyDetail, getSpinnerFrame, } from "./display.js";
import { recordScan, getFormattedStats, loadSeenBounties, saveSeenBounties, resetStats, } from "./store.js";
const program = new Command();
program
    .name("ghbounty")
    .description("GitHub bounty aggregator — find and track bounties across GitHub")
    .version("1.0.0");
// ─── scan command ───────────────────────────────────────────────────────────
program
    .command("scan")
    .description("Scan GitHub for open bounty issues")
    .option("--min <amount>", "Minimum bounty amount in USD", parseInt)
    .option("--max <amount>", "Maximum bounty amount in USD", parseInt)
    .option("--lang <language>", "Filter by programming language")
    .option("--sort <field>", "Sort by: created, updated, comments", "updated")
    .option("--limit <n>", "Max results to show", parseInt)
    .option("--deep", "Deep scan with multiple search strategies")
    .option("--json", "Output as JSON")
    .option("--detail", "Show detailed view of each bounty")
    .action(async (opts) => {
    const startTime = Date.now();
    // Show scanning indicator
    process.stdout.write("\n  Scanning GitHub for bounties");
    const spinnerInterval = setInterval(() => {
        const frame = getSpinnerFrame(Math.floor(Date.now() / 100));
        process.stdout.write(`\r  ${frame} Scanning GitHub for bounties...`);
    }, 100);
    try {
        const scanOpts = {
            minAmount: opts.min,
            maxAmount: opts.max,
            language: opts.lang,
            sort: opts.sort,
            limit: opts.limit || 30,
        };
        let bounties;
        if (opts.deep) {
            bounties = await deepScan(scanOpts);
        }
        else {
            bounties = await scanBounties(scanOpts);
        }
        clearInterval(spinnerInterval);
        process.stdout.write("\r" + " ".repeat(60) + "\r"); // Clear spinner line
        const elapsed = Date.now() - startTime;
        if (bounties.length === 0) {
            console.log(renderNoResults({ language: opts.lang, minAmount: opts.min }));
            return;
        }
        // Record stats
        const totalValue = bounties
            .filter((b) => b.amount !== null)
            .reduce((sum, b) => sum + (b.amount || 0), 0);
        recordScan(bounties.length, totalValue, bounties.map((b) => b.language), bounties.map((b) => b.repo));
        if (opts.json) {
            console.log(JSON.stringify(bounties, null, 2));
            return;
        }
        console.log(renderSummary(bounties, elapsed));
        if (opts.detail) {
            for (const bounty of bounties) {
                console.log(renderBountyDetail(bounty));
            }
        }
        else {
            console.log(renderTable(bounties));
        }
        console.log(`\n  \x1b[2mTip: Use --detail for full info, or --json for machine-readable output\x1b[0m\n`);
    }
    catch (err) {
        clearInterval(spinnerInterval);
        process.stdout.write("\r" + " ".repeat(60) + "\r");
        console.error(`\n  \x1b[31mError:\x1b[0m ${err.message}\n`);
        process.exit(1);
    }
});
// ─── watch command ──────────────────────────────────────────────────────────
program
    .command("watch")
    .description("Continuously monitor for new bounties with desktop notifications")
    .option("--min <amount>", "Minimum bounty amount in USD", parseInt)
    .option("--lang <language>", "Filter by programming language")
    .option("--interval <seconds>", "Check interval in seconds (default: 300)", parseInt)
    .option("--quiet", "Only notify, don't print to console")
    .action(async (opts) => {
    const intervalSec = opts.interval || 300;
    const seen = loadSeenBounties();
    console.log(`\n  \x1b[1m\x1b[36mghbounty\x1b[0m — Watch Mode`);
    console.log(`  Checking every ${intervalSec}s for new bounties...`);
    if (opts.lang)
        console.log(`  Language filter: ${opts.lang}`);
    if (opts.min)
        console.log(`  Min amount: $${opts.min}`);
    console.log(`  Press Ctrl+C to stop.\n`);
    const check = async () => {
        const timestamp = new Date().toLocaleTimeString();
        try {
            const bounties = await scanBounties({
                minAmount: opts.min,
                language: opts.lang,
                limit: 50,
            });
            const newBounties = bounties.filter((b) => !seen.has(b.url));
            if (newBounties.length > 0) {
                // Mark as seen
                for (const b of newBounties) {
                    seen.add(b.url);
                }
                saveSeenBounties(seen);
                // Record stats
                const totalValue = newBounties
                    .filter((b) => b.amount !== null)
                    .reduce((sum, b) => sum + (b.amount || 0), 0);
                recordScan(newBounties.length, totalValue, newBounties.map((b) => b.language), newBounties.map((b) => b.repo));
                // Notify
                await notifyBatchBounties(newBounties);
                if (!opts.quiet) {
                    console.log(`  \x1b[32m[${timestamp}]\x1b[0m ${newBounties.length} new bounties found!`);
                    console.log(renderTable(newBounties));
                    console.log();
                }
            }
            else {
                if (!opts.quiet) {
                    process.stdout.write(`\r  \x1b[2m[${timestamp}] No new bounties. Next check in ${intervalSec}s...\x1b[0m`);
                }
            }
        }
        catch (err) {
            console.error(`\n  \x1b[31m[${timestamp}] Error: ${err.message}\x1b[0m`);
        }
    };
    // Initial check
    await check();
    // Periodic checks
    setInterval(check, intervalSec * 1000);
});
// ─── stats command ──────────────────────────────────────────────────────────
program
    .command("stats")
    .description("Show your bounty hunting statistics")
    .option("--reset", "Reset all stats")
    .option("--json", "Output as JSON")
    .action((opts) => {
    if (opts.reset) {
        resetStats();
        console.log("\n  \x1b[32mStats reset successfully.\x1b[0m\n");
        return;
    }
    const stats = getFormattedStats();
    if (opts.json) {
        console.log(JSON.stringify(stats, null, 2));
        return;
    }
    console.log(renderStats(stats));
});
// ─── open command (bonus utility) ───────────────────────────────────────────
program
    .command("open <url>")
    .description("Open a bounty URL in your browser")
    .action((url) => {
    import("node:child_process").then(({ execSync }) => {
        try {
            if (process.platform === "darwin") {
                execSync(`open "${url}"`);
            }
            else if (process.platform === "linux") {
                execSync(`xdg-open "${url}"`);
            }
            else {
                execSync(`start "${url}"`);
            }
            console.log(`\n  Opened: ${url}\n`);
        }
        catch {
            console.log(`\n  Could not open browser. URL: ${url}\n`);
        }
    });
});
program.parse();
//# sourceMappingURL=index.js.map