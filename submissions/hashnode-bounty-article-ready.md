---
title: How I Built an AI-Powered Bounty Hunting System That Finds and Solves GitHub Issues Automatically
subtitle: A zero-dependency Node.js system that monitors bounty platforms, filters opportunities, and uses AI to generate fixes — earning $500-$1,500/month from open source
slug: ai-powered-bounty-hunting-system
tags: javascript, nodejs, opensource, ai, automation
---

Open source bounties are real money. Platforms like Algora, Expensify's Help Wanted program, and dozens of smaller bounty boards collectively post hundreds of issues per week with cash rewards attached — typically $250 to $5,000 per issue. The problem is not supply. The problem is that by the time you manually find an interesting bounty, read the issue, clone the repo, understand the codebase, and write a fix, someone else has already submitted a pull request.

So I built a system that automates the entire pipeline: monitoring bounty sources in real time, filtering for issues I can actually solve, analyzing the codebases, and generating candidate fixes. The monitor runs every 10 minutes on a cron job. When it finds something worth pursuing, it pings my phone. When I sit down to work, the solution is often already half-written.

This article walks through the architecture, the actual code, the real bounties I have pursued, and honest numbers on what this approach earns.

## Prerequisites

To follow along, you will need:

- **Node.js 18+** (for built-in `fetch` support)
- **GitHub CLI** (`gh`) installed and authenticated — run `gh auth status` to verify
- **A macOS, Linux, or WSL environment** for cron scheduling
- Basic familiarity with the GitHub API and JavaScript/TypeScript

## The Bounty Landscape in 2026

Before diving into code, it helps to understand where the money comes from.

**Algora** is the largest bounty aggregator. Projects post issues with explicit dollar amounts from $200 to $5,000. On any given day, 10-15 open bounties above $200 exist in TypeScript, JavaScript, and Python alone.

**Expensify** runs one of the most consistent programs. Nearly every "Help Wanted" issue in `Expensify/App` carries a $250 bounty, paid through Upwork after merge.

**AsyncAPI, Supabase, Cal.com, and others** run formal bounty programs. $100-$500 per issue is typical for mid-complexity bugs.

**GitHub Issues with `label:bounty`** is the long tail. Individual maintainers attach bounties across thousands of repositories. Harder to find, but less competitive.

## Architecture: Monitor, Filter, Solve

The system has three stages:

```
┌─────────────────┐     ┌──────────────────┐     ┌──────────────────┐
│  Bounty Monitor  │────►│  Filter + Score  │────►│   Solver Agent   │
│  (cron, 10 min)  │     │  (lang, amount)  │     │  (AI + codebase) │
└─────────────────┘     └──────────────────┘     └──────────────────┘
        │                        │                        │
   Algora scraper          $200+ minimum            Clone + analyze
   GitHub API search       TS/JS/Python only        Generate patch
   Deduplication           Skip aggregates          Write tests
```

**Stage 1: The Monitor** scrapes Algora's HTML and queries the GitHub Search API for issues labeled `bounty` created in the last 2 hours.

**Stage 2: Filtering** eliminates bounties below $200, bounties in languages I do not work with, and duplicate entries. New bounties trigger a macOS notification.

**Stage 3: The Solver** is a semi-automated step where I point an AI coding agent at the issue. It clones the repo, traces code paths, and generates a patch with tests.

## Building the Bounty Monitor

The monitor is a single Node.js file with zero external dependencies. No npm install, no build step. It uses Node's built-in `fetch` and `child_process`.

Here is the configuration:

```javascript
const MIN_BOUNTY_USD = 200;
const ALGORA_URL = "https://algora.io/bounties";
const LOG_PATH = path.join(__dirname, "bounty-log.json");
const RELEVANT_LANGUAGES = new Set([
  "typescript", "javascript", "python",
  "ts", "js", "py", "node", "nodejs",
  "react", "next", "nextjs", "vue", "nuxt",
  "svelte", "deno", "bun", "django", "flask", "fastapi",
]);
const MAX_BOUNTY_AGE_HOURS = 2;
```

### Scraping Algora Without a DOM Parser

Without jsdom or cheerio (zero dependencies), I parse the HTML with regex. Strategy 1 looks for HTML chunks containing both anchor tags and dollar amounts:

```javascript
const chunkRegex =
  /(<a[^>]*href="([^"]*)"[^>]*>[\s\S]*?<\/a>[\s\S]{0,500}?\$[\d,]+|(?:\$[\d,]+)[\s\S]{0,500}?<a[^>]*href="([^"]*)"[^>]*>)/gi;
```

Strategy 2 is a broader sweep finding any dollar amount with surrounding context:

```javascript
const broadRegex = /.{0,300}\$\s?[\d,]+(?:\.\d{2})?.{0,300}/gi;
```

The parser filters out noise — pricing tables, "total paid" statistics, and subscription costs — and deduplicates results, preferring entries with specific GitHub URLs.

### Querying GitHub's Search API

The monitor uses `gh` CLI for authenticated requests with a fallback to unauthenticated fetch:

```javascript
const since = new Date(
  Date.now() - MAX_BOUNTY_AGE_HOURS * 60 * 60 * 1000
).toISOString();
const query = `label:bounty created:>=${since}`;

let result;
try {
  result = execSync(
    `gh api "search/issues?q=${encodedQuery}&sort=created&order=desc&per_page=100"`,
    { encoding: "utf-8", timeout: 30000 }
  );
} catch {
  const resp = await fetch(
    `https://api.github.com/search/issues?q=${encodedQuery}`
  );
  result = await resp.text();
}
```

Bounty amounts are parsed from issue titles, bodies, and labels — they hide in all three places.

### Notifications

New bounties trigger a macOS notification using osascript with the Glass sound. All seen bounties are persisted to `bounty-log.json` for deduplication.

## Real Bounty Examples

### Example 1: Expensify/App #85632 ($250)

The issue: reason field is not mandatory when closing an account. The fix was one line — adding `'reasonForLeaving'` to the validation array:

```typescript
// Before
const errors = getFieldRequiredErrors(values, ['phoneOrEmail'], translate);

// After
const errors = getFieldRequiredErrors(values, ['reasonForLeaving', 'phoneOrEmail'], translate);
```

The AI agent found this by searching for `getFieldRequiredErrors` calls across the codebase.

### Example 2: AsyncAPI/CLI #2027

CLI hangs indefinitely when `--registry-url` points to an unreachable host. The fix added an `AbortController` with a 5-second timeout and specific error messages for different failure modes.

## The Economics

Let me be direct:

| Metric | Value |
|--------|-------|
| Time to build the system | ~10 hours |
| Time per bounty | 30-60 minutes |
| Submission merge rate | ~25% |
| Monthly earnings (5-10 hrs/week) | $500-$1,500 |
| Effective hourly rate | $25-$50 |

The value proposition is not the hourly rate — it is that monitoring runs while you sleep and every merged PR builds your open source profile.

## Quick Start

```bash
mkdir bounty-monitor && cd bounty-monitor

# Create bounty-monitor.js (single file, zero deps)
node bounty-monitor.js  # Test manually

# Add to cron
crontab -e
# */10 * * * * /usr/local/bin/node /path/to/bounty-monitor.js >> bounty-monitor.log 2>&1
```

## Conclusion

The bounty monitor is under 500 lines of zero-dependency Node.js. No infrastructure, no servers, no databases. It compresses a 4-8 hour manual workflow into 30-60 minutes of review and refinement. At $500-$1,500 per month while building your open source profile, the return on investment is hard to beat.

---

*Check out my developer tools:*

- **[websnap-reader](https://www.npmjs.com/package/websnap-reader)** — Convert any webpage to clean Markdown for LLM/AI pipelines
- **[gitpulse](https://www.npmjs.com/package/gitpulse)** — GitHub activity analytics from the command line
- **[depcheck-ai](https://www.npmjs.com/package/depcheck-ai)** — AI-powered dependency vulnerability scanner
- **[ghbounty](https://www.npmjs.com/package/ghbounty)** — Find and track GitHub bounties from your terminal
- **[repo-readme-gen](https://www.npmjs.com/package/repo-readme-gen)** — Auto-generate professional README files for any repo

*GitHub: [@chengyixu](https://github.com/chengyixu) | Email: chengyixu@outlook.com*
