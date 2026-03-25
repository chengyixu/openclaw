#!/usr/bin/env node

/**
 * Bounty Monitor
 *
 * Monitors open bounties from two sources:
 *   1. Algora (https://algora.io/bounties) — scraped from HTML
 *   2. GitHub Issues with label:bounty created in the last 2 hours
 *
 * Filters for TypeScript/JavaScript/Python bounties worth $200+.
 * Sends macOS notifications and logs results to bounty-log.json.
 *
 * Usage:  node bounty-monitor.js
 * No external dependencies — uses Node.js built-in fetch + child_process.
 */

const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const MIN_BOUNTY_USD = 200;
const ALGORA_URL = "https://algora.io/bounties";
const LOG_PATH = path.join(__dirname, "bounty-log.json");
const RELEVANT_LANGUAGES = new Set([
  "typescript",
  "javascript",
  "python",
  "ts",
  "js",
  "py",
  "node",
  "nodejs",
  "react",
  "next",
  "nextjs",
  "vue",
  "nuxt",
  "svelte",
  "deno",
  "bun",
  "django",
  "flask",
  "fastapi",
]);
const MAX_BOUNTY_AGE_HOURS = 2;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function log(msg) {
  const ts = new Date().toISOString();
  console.log(`[${ts}] ${msg}`);
}

function sendNotification(title, message) {
  try {
    const escapedTitle = title.replace(/"/g, '\\"');
    const escapedMsg = message.replace(/"/g, '\\"');
    execSync(
      `osascript -e 'display notification "${escapedMsg}" with title "${escapedTitle}" sound name "Glass"'`
    );
  } catch {
    // Notification failure is non-fatal
  }
}

function loadLog() {
  try {
    const raw = fs.readFileSync(LOG_PATH, "utf-8");
    return JSON.parse(raw);
  } catch {
    return { seen: {}, entries: [] };
  }
}

function saveLog(data) {
  fs.writeFileSync(LOG_PATH, JSON.stringify(data, null, 2), "utf-8");
}

/** Extract a dollar amount from a string. Returns the numeric value or null. */
function parseDollarAmount(text) {
  if (!text) return null;
  // Match patterns like $500, $1,000, $1000, $200.00, US$300, USD 500
  const patterns = [
    /\$\s?([\d,]+(?:\.\d{2})?)/,
    /USD\s?([\d,]+(?:\.\d{2})?)/i,
    /US\$\s?([\d,]+(?:\.\d{2})?)/i,
    /([\d,]+(?:\.\d{2})?)\s?\$/, // trailing dollar sign
    /([\d,]+(?:\.\d{2})?)\s?USD/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) {
      return parseFloat(m[1].replace(/,/g, ""));
    }
  }
  return null;
}

/** Check if text references a relevant language. */
function matchesLanguage(text) {
  if (!text) return false;
  const lower = text.toLowerCase();
  for (const lang of RELEVANT_LANGUAGES) {
    if (lower.includes(lang)) return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Source 1: Algora Bounties
// ---------------------------------------------------------------------------

async function fetchAlgoraBounties() {
  log("Fetching Algora bounties...");
  const bounties = [];

  try {
    const resp = await fetch(ALGORA_URL, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
    });

    if (!resp.ok) {
      log(`Algora returned HTTP ${resp.status}`);
      return bounties;
    }

    const html = await resp.text();

    // Strategy 1: Look for bounty cards / links with dollar amounts.
    // Algora typically renders bounty cards with amounts like "$500" and links to issues.
    // We parse with regex since we have no DOM parser.

    // Find all anchor tags that might be bounty links with context
    // Look for chunks that contain dollar amounts near links
    const chunkRegex =
      /(<a[^>]*href="([^"]*)"[^>]*>[\s\S]*?<\/a>[\s\S]{0,500}?\$[\d,]+|(?:\$[\d,]+)[\s\S]{0,500}?<a[^>]*href="([^"]*)"[^>]*>)/gi;
    let chunkMatch;
    while ((chunkMatch = chunkRegex.exec(html)) !== null) {
      const chunk = chunkMatch[0];
      const amount = parseDollarAmount(chunk);
      const linkMatch = chunk.match(/href="([^"]*(?:github|bounty|issue)[^"]*)"/i);
      if (amount && amount >= MIN_BOUNTY_USD) {
        const link = linkMatch ? linkMatch[1] : null;
        bounties.push({
          source: "algora",
          title: `Algora Bounty`,
          amount,
          url: link
            ? link.startsWith("http")
              ? link
              : `https://algora.io${link}`
            : ALGORA_URL,
          language: null,
          raw: chunk.substring(0, 200),
        });
      }
    }

    // Strategy 2: Broader scan — find all dollar amounts in the page with surrounding context
    // This catches bounties even if the HTML structure is unconventional
    const broadRegex = /.{0,300}\$\s?[\d,]+(?:\.\d{2})?.{0,300}/gi;
    let broadMatch;
    while ((broadMatch = broadRegex.exec(html)) !== null) {
      const segment = broadMatch[0];
      const amount = parseDollarAmount(segment);
      if (!amount || amount < MIN_BOUNTY_USD) continue;

      // Skip aggregate / stats amounts (e.g., "total paid", "rewarded")
      // and anything that looks like pricing rather than a single bounty
      const lowerSeg = segment.toLowerCase();
      if (
        lowerSeg.includes("pricing") ||
        lowerSeg.includes("subscription") ||
        lowerSeg.includes("per month") ||
        lowerSeg.includes("/mo") ||
        lowerSeg.includes("total") ||
        lowerSeg.includes("rewarded") ||
        lowerSeg.includes("paid out") ||
        lowerSeg.includes("earned")
      )
        continue;

      // Skip unrealistically large amounts (> $50k likely aggregate stats)
      if (amount > 50000) continue;

      // Try to extract a link
      const linkM = segment.match(/href="([^"]*)"/);
      let url = ALGORA_URL;
      if (linkM) {
        url = linkM[1].startsWith("http")
          ? linkM[1]
          : `https://algora.io${linkM[1]}`;
      }

      // Try to extract a title
      const titleM = segment.match(/>([^<]{5,80})</);
      const title = titleM ? titleM[1].trim() : `Algora Bounty ($${amount})`;

      // Check for language relevance in context
      const langMatch = matchesLanguage(segment);

      bounties.push({
        source: "algora",
        title,
        amount,
        url,
        language: langMatch ? "detected" : null,
        raw: segment.replace(/<[^>]*>/g, " ").substring(0, 200).trim(),
      });
    }

    // Deduplicate: prefer entries with specific GitHub URLs over generic ones
    const seenByAmount = new Map(); // amount -> best bounty
    for (const b of bounties) {
      const hasSpecificUrl =
        b.url !== ALGORA_URL && b.url.includes("github.com");
      const key = `${b.url}|${b.amount}`;
      const amtKey = `${b.amount}`;

      // If we already have this exact URL+amount, skip
      if (seenByAmount.has(key)) continue;

      // If we have a generic-URL entry for this amount, and this one has a
      // specific URL, replace it
      const existingGeneric = seenByAmount.get(`generic|${amtKey}`);
      if (existingGeneric && hasSpecificUrl) {
        seenByAmount.delete(`generic|${amtKey}`);
      }
      // If we already have a specific-URL entry for this amount, skip generic
      if (!hasSpecificUrl) {
        let dominated = false;
        for (const [k] of seenByAmount) {
          if (k.includes(`|${amtKey}`) && !k.startsWith("generic|")) {
            dominated = true;
            break;
          }
        }
        if (dominated) continue;
        seenByAmount.set(`generic|${amtKey}`, b);
      } else {
        seenByAmount.set(key, b);
      }
    }
    const deduped = [...seenByAmount.values()];

    log(`Found ${deduped.length} Algora bounties >= $${MIN_BOUNTY_USD}`);
    return deduped;
  } catch (err) {
    log(`Error fetching Algora: ${err.message}`);
    return bounties;
  }
}

// ---------------------------------------------------------------------------
// Source 2: GitHub Issues with label:bounty (< 2 hours old)
// ---------------------------------------------------------------------------

async function fetchGitHubBounties() {
  log("Fetching GitHub bounty issues (last 2 hours)...");
  const bounties = [];

  try {
    const since = new Date(
      Date.now() - MAX_BOUNTY_AGE_HOURS * 60 * 60 * 1000
    ).toISOString();

    // Search GitHub issues with label "bounty" created recently
    // Using gh api to leverage authenticated requests
    const queries = [
      `label:bounty created:>=${since}`,
      `label:bounty language:typescript created:>=${since}`,
      `label:bounty language:javascript created:>=${since}`,
      `label:bounty language:python created:>=${since}`,
    ];

    // Use the broadest query and filter locally
    const query = `label:bounty created:>=${since}`;
    const encodedQuery = encodeURIComponent(query);

    let result;
    try {
      result = execSync(
        `gh api "search/issues?q=${encodedQuery}&sort=created&order=desc&per_page=100" 2>/dev/null`,
        { encoding: "utf-8", timeout: 30000 }
      );
    } catch {
      // Fallback: try with fetch using unauthenticated API
      log("gh api failed, trying unauthenticated GitHub API...");
      const resp = await fetch(
        `https://api.github.com/search/issues?q=${encodedQuery}&sort=created&order=desc&per_page=100`,
        {
          headers: {
            Accept: "application/vnd.github+json",
            "User-Agent": "bounty-monitor/1.0",
          },
        }
      );
      if (!resp.ok) {
        log(`GitHub API returned HTTP ${resp.status}`);
        return bounties;
      }
      result = await resp.text();
    }

    const data = JSON.parse(result);
    const items = data.items || [];

    log(`GitHub search returned ${items.length} issues`);

    for (const issue of items) {
      const text = `${issue.title} ${issue.body || ""} ${(issue.labels || [])
        .map((l) => l.name)
        .join(" ")}`;

      // Parse bounty amount from title, body, or labels
      let amount = parseDollarAmount(text);

      // Also check labels for amount patterns like "bounty-500" or "$500"
      for (const label of issue.labels || []) {
        const labelAmount = parseDollarAmount(label.name);
        if (labelAmount && (!amount || labelAmount > amount)) {
          amount = labelAmount;
        }
        // Check for patterns like "bounty/500" or "reward:500"
        const numMatch = label.name.match(
          /(?:bounty|reward)[\/:\-_]?\s?(\d+)/i
        );
        if (numMatch) {
          const parsed = parseInt(numMatch[1], 10);
          if (parsed >= MIN_BOUNTY_USD && (!amount || parsed > amount)) {
            amount = parsed;
          }
        }
      }

      if (!amount || amount < MIN_BOUNTY_USD) continue;

      // Check language relevance — look at repo URL, labels, title, body
      const repoUrl = issue.repository_url || "";
      const isRelevantLang =
        matchesLanguage(text) || matchesLanguage(repoUrl);

      // Fetch repo language if we can
      let repoLang = null;
      if (issue.repository_url) {
        try {
          const repoResp = await fetch(issue.repository_url, {
            headers: {
              Accept: "application/vnd.github+json",
              "User-Agent": "bounty-monitor/1.0",
            },
          });
          if (repoResp.ok) {
            const repoData = await repoResp.json();
            repoLang = (repoData.language || "").toLowerCase();
          }
        } catch {
          // Non-fatal
        }
      }

      const langRelevant =
        isRelevantLang ||
        ["typescript", "javascript", "python"].includes(repoLang);

      if (!langRelevant) {
        log(
          `  Skipping (wrong language): ${issue.title} [${repoLang || "unknown"}]`
        );
        continue;
      }

      bounties.push({
        source: "github",
        title: issue.title,
        amount,
        url: issue.html_url,
        language: repoLang || "detected",
        repoUrl: issue.repository_url,
        createdAt: issue.created_at,
        labels: (issue.labels || []).map((l) => l.name),
      });
    }

    log(
      `Found ${bounties.length} GitHub bounties >= $${MIN_BOUNTY_USD} in TS/JS/Python`
    );
    return bounties;
  } catch (err) {
    log(`Error fetching GitHub bounties: ${err.message}`);
    return bounties;
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  console.log("=".repeat(60));
  log("Bounty Monitor starting...");
  console.log(`  Min bounty:  $${MIN_BOUNTY_USD}`);
  console.log(`  Languages:   TypeScript, JavaScript, Python`);
  console.log(`  Max age:     ${MAX_BOUNTY_AGE_HOURS} hours (GitHub)`);
  console.log(`  Log file:    ${LOG_PATH}`);
  console.log("=".repeat(60));
  console.log();

  // Load previous log to detect new bounties
  const logData = loadLog();

  // Fetch from both sources in parallel
  const [algoraBounties, githubBounties] = await Promise.all([
    fetchAlgoraBounties(),
    fetchGitHubBounties(),
  ]);

  const allBounties = [...algoraBounties, ...githubBounties];

  console.log();
  console.log("=".repeat(60));
  console.log(`  RESULTS: ${allBounties.length} bounties found`);
  console.log("=".repeat(60));
  console.log();

  if (allBounties.length === 0) {
    log("No matching bounties found this run.");
    // Still update the log with the timestamp
    logData.lastRun = new Date().toISOString();
    saveLog(logData);
    return;
  }

  let newCount = 0;

  for (const bounty of allBounties) {
    const key = `${bounty.source}:${bounty.url}:${bounty.amount}`;
    const isNew = !logData.seen[key];

    // Print to stdout
    const marker = isNew ? "[NEW]" : "[SEEN]";
    console.log(`${marker} $${bounty.amount} — ${bounty.title}`);
    console.log(`       Source:   ${bounty.source}`);
    console.log(`       URL:      ${bounty.url}`);
    if (bounty.language) {
      console.log(`       Language: ${bounty.language}`);
    }
    if (bounty.labels) {
      console.log(`       Labels:   ${bounty.labels.join(", ")}`);
    }
    if (bounty.createdAt) {
      console.log(`       Created:  ${bounty.createdAt}`);
    }
    console.log();

    // Send notification for new bounties
    if (isNew) {
      newCount++;
      sendNotification(
        `Bounty: $${bounty.amount}`,
        `${bounty.title}\n${bounty.url}`
      );

      // Mark as seen
      logData.seen[key] = {
        firstSeen: new Date().toISOString(),
        amount: bounty.amount,
        url: bounty.url,
      };

      // Add to entries log
      logData.entries.push({
        ...bounty,
        foundAt: new Date().toISOString(),
      });
    }
  }

  // Keep entries log manageable (last 500)
  if (logData.entries.length > 500) {
    logData.entries = logData.entries.slice(-500);
  }

  // Clean up old seen entries (older than 7 days)
  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  for (const [key, val] of Object.entries(logData.seen)) {
    if (new Date(val.firstSeen).getTime() < sevenDaysAgo) {
      delete logData.seen[key];
    }
  }

  logData.lastRun = new Date().toISOString();
  saveLog(logData);

  console.log("-".repeat(60));
  log(`Done. ${newCount} new bounties notified. ${allBounties.length} total.`);
  log(`Log saved to ${LOG_PATH}`);

  // Summary notification if multiple new bounties
  if (newCount > 1) {
    sendNotification(
      "Bounty Monitor",
      `Found ${newCount} new bounties >= $${MIN_BOUNTY_USD}!`
    );
  }
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
