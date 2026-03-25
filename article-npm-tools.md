# How to Build and Sell CLI Tools on npm: A Developer's Side Income Guide

Every developer has built a quick script to solve an annoying problem. A URL scraper. A log parser. A deployment helper. These throwaway utilities live in your `~/scripts` folder, unnamed and unloved. But here is the thing: someone else has the exact same problem and would pay $15 to never think about it again.

CLI tools are the most underrated digital product category for developers. They require no design skills, no frontend framework knowledge, and no infrastructure to host. You write TypeScript, publish to npm, list on Gumroad, and collect payments while you sleep. This guide walks through the entire pipeline — from idea validation through first sale — using real tools I built and shipped in under a week each.

## Why CLI Tools Are the Perfect Developer Side Product

Most developer side-income advice pushes you toward SaaS, courses, or ebooks. All of those require skills outside your core competency — UI design, video production, or months of sustained writing. CLI tools need one thing: you solving a problem in code.

The economics work because of three structural advantages:

**Zero marginal cost.** Once the tool is written, every sale is pure profit minus the Gumroad fee (typically 10% + 30 cents per transaction). No servers to scale. No bandwidth costs. No customer support infrastructure.

**Built-in distribution via npm.** The npm registry has over 2.5 million packages and developers search it daily. A well-named, well-described package shows up in `npm search` results. Your README is your sales page.

**Compounding portfolio effect.** Each tool you ship makes the next one easier to sell. Buyers of tool one become email subscribers who buy tool two on launch day. At $20/sale, 50 sales a month is $1,000 — achievable within six months of consistent shipping.

## Choosing the Right Tool Idea

The best CLI tool ideas come from your own workflow friction. Every time you open a browser to do something repetitive, ask: could a terminal command do this faster?

For validation, use npm trends and GitHub search:

1. **npm search for existing solutions.** Run `npm search <your-idea>` and check download counts on npmjs.com. If nothing exists, you either found a gap or the problem is too niche. If packages exist but have low downloads and outdated codebases, that is your opening.

2. **GitHub issue mining.** Search GitHub issues for phrases like "I wish there was a CLI for..." or "is there a command-line tool that...". These are pre-validated problems with people actively seeking solutions.

3. **Developer community scanning.** Monitor r/commandline, r/node, Hacker News "Ask HN" threads, and Dev.to for repeated workflow complaints.

Here are categories that consistently sell:

- **Data extraction tools** — scraping, parsing, converting between formats
- **API aggregators** — combining multiple API sources into a single command
- **Workflow automation** — deployment helpers, repository management, file processing
- **Developer intelligence** — monitoring trends, tracking metrics, scanning for opportunities

The two tools we will reference throughout this article hit two of those categories: `websnap-reader` (data extraction — turns any URL into clean markdown) and `ghbounty` (API aggregation — scans GitHub for open bounty issues). Both shipped in under 40 hours of total development time.

## Project Setup: TypeScript, Commander, and the Zero-Dep Philosophy

Every paid CLI tool should follow the same project structure. TypeScript for type safety and professional credibility. Commander for argument parsing. And as few dependencies as humanly possible.

Why minimize dependencies? Three reasons: faster install time (customers notice), smaller attack surface (enterprises care), and fewer breaking changes to maintain. The `ghbounty` tool ships with exactly one runtime dependency — `commander`:

```json
{
  "name": "ghbounty",
  "version": "1.0.0",
  "description": "GitHub bounty aggregator CLI — find and track bounties across GitHub",
  "type": "module",
  "main": "dist/index.js",
  "bin": {
    "ghbounty": "dist/index.js"
  },
  "scripts": {
    "build": "tsc",
    "dev": "tsc --watch",
    "start": "node dist/index.js",
    "prepublishOnly": "npm run build"
  },
  "keywords": [
    "github", "bounty", "bug-bounty", "cli", "open-source", "rewards"
  ],
  "license": "MIT",
  "dependencies": {
    "commander": "^12.1.0"
  },
  "devDependencies": {
    "@types/node": "^22.0.0",
    "typescript": "^5.7.0"
  }
}
```

Key details: the `bin` field maps a command name to your entry point so `npm install -g ghbounty` makes `ghbounty` available globally. The `prepublishOnly` script ensures TypeScript compiles before every publish. The `keywords` array is npm's SEO — choose 5-7 terms developers would actually search for.

For `websnap-reader`, we needed one additional dependency — `node-html-markdown` — but the total stays at two runtime deps:

```json
{
  "name": "websnap-reader",
  "description": "Turn any URL into clean markdown. A better reader mode for your terminal.",
  "bin": {
    "websnap": "dist/index.js"
  },
  "dependencies": {
    "commander": "^12.1.0",
    "node-html-markdown": "^1.3.0"
  },
  "engines": {
    "node": ">=18.0.0"
  },
  "files": [
    "dist",
    "README.md"
  ]
}
```

The `files` array whitelists what gets published. Without it, you ship your entire repo — including test fixtures and `.env` files. Always be explicit.

Your `tsconfig.json` should use strict settings:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "declaration": true
  },
  "include": ["src"]
}
```

Target ES2022 or later to use `fetch()`, `structuredClone()`, and top-level await without polyfills. Node 18+ ships with all of these natively.

## Building the Core: The Fetcher-Parser-Formatter Pattern

Every CLI tool that processes external data follows the same three-stage pipeline. I call it the Fetcher-Parser-Formatter pattern. Once you internalize it, you can build any data-processing CLI in a weekend.

**Stage 1: Fetcher** — Acquires raw data from an external source (HTTP, filesystem, API).

**Stage 2: Parser** — Transforms raw data into a structured internal representation.

**Stage 3: Formatter** — Converts the structured data into user-facing output (table, markdown, JSON).

Here is how `websnap-reader` implements this. The fetcher tries Chrome DevTools Protocol first (for JavaScript-rendered pages), then falls back to plain HTTP:

```typescript
// fetcher.ts
export async function fetchPage(
  url: string,
  options: FetchOptions = {}
): Promise<string> {
  const { cdpEndpoint = "http://127.0.0.1:9222", timeout = 15000 } = options;

  try {
    const html = await fetchViaCDP(url, cdpEndpoint, timeout, options.userAgent);
    return html;
  } catch (cdpErr: any) {
    process.stderr.write(
      `\x1b[90mCDP unavailable, using HTTP fetch...\x1b[0m\n`
    );
  }

  return fetchViaHTTP(url, timeout, options.userAgent);
}
```

This graceful degradation pattern is critical for paid tools. The customer does not care whether you use CDP or raw HTTP. They care that the command works. Always try the premium path first, fall back silently.

The parser takes raw HTML and extracts structured content. This is where your tool's real value lives — the gnarly, regex-heavy code that nobody wants to write themselves:

```typescript
// parser.ts
export interface ParsedArticle {
  title: string;
  author: string | null;
  date: string | null;
  content: string;
  textContent: string;
  wordCount: number;
  readingTime: string;
}

export function parseContent(html: string, url: string): ParsedArticle {
  const title = extractTitle(html);
  const author = extractMeta(html, [
    'meta[name="author"]',
    'meta[property="article:author"]',
  ]);

  let cleanedHtml = removeTagsCompletely(html, REMOVE_TAGS);
  cleanedHtml = removeNoiseElements(cleanedHtml);
  const contentHtml = extractMainContent(cleanedHtml);

  const textContent = htmlToPlainText(contentHtml);
  const words = textContent.split(/\s+/).filter((w) => w.length > 0);

  return {
    title,
    author: author ? cleanText(author) : null,
    content: contentHtml,
    textContent,
    wordCount: words.length,
    readingTime: `${Math.max(1, Math.ceil(words.length / 238))} min read`,
    // ...
  };
}
```

The same pattern applies to `ghbounty`. The scanner (fetcher) hits the GitHub Search API. The parser extracts dollar amounts from issue titles, labels, and bodies using layered regex patterns:

```typescript
// parser.ts (ghbounty)
const DOLLAR_PATTERNS = [
  /\$\s?([\d,]+(?:\.\d{1,2})?)\s?k?\b/gi,
  /([\d,]+(?:\.\d{1,2})?)\s?(?:USD|usd)\b/g,
  /([\d,]+(?:\.\d{1,2})?)\s?dollars?\b/gi,
  /(?:bounty|reward|prize|payout)\s*[:=]\s*\$?\s*([\d,]+(?:\.\d{1,2})?)\s?k?\b/gi,
];

export function parseIssueBounty(
  title: string,
  labels: string[],
  body: string | null
): ParsedBounty {
  const titleAmounts = extractFromText(title, "title");
  const labelAmounts = extractFromLabels(labels);
  const bodyAmounts = body ? extractFromText(body, "body") : [];

  const allAmounts = [...titleAmounts, ...labelAmounts, ...bodyAmounts];

  // Deduplicate by value, keeping highest-priority source
  const uniqueMap = new Map<number, BountyAmount>();
  const priority: Record<string, number> = { title: 3, label: 2, body: 1 };

  for (const amt of allAmounts) {
    const existing = uniqueMap.get(amt.value);
    if (!existing || priority[amt.source] > priority[existing.source]) {
      uniqueMap.set(amt.value, amt);
    }
  }

  const amounts = Array.from(uniqueMap.values()).sort(
    (a, b) => b.value - a.value
  );

  return {
    amounts,
    bestAmount: amounts.length > 0 ? amounts[0].value : null,
    hasBounty: amounts.length > 0,
  };
}
```

The formatter in `ghbounty` renders colored terminal tables with proper column alignment, ANSI color coding for amount tiers, and relative date formatting — the kind of polish that distinguishes a paid tool from a script:

```typescript
// display.ts (ghbounty)
function colorAmount(amount: string): string {
  if (amount === "TBD") return c("dim", amount);
  const num = parseInt(amount.replace(/[$,]/g, ""));
  if (num >= 1000) return c("green", c("bold", amount));
  if (num >= 500) return c("green", amount);
  if (num >= 100) return c("yellow", amount);
  return amount;
}
```

This three-file structure (`fetcher.ts`, `parser.ts`, `formatter.ts` — or domain-equivalent names like `scanner.ts`, `display.ts`) keeps your codebase navigable and testable. Each stage has a single responsibility and a clean interface.

## Wiring It Together with Commander

Your `index.ts` orchestrates the pipeline. Here is the pattern from `ghbounty`:

```typescript
#!/usr/bin/env node

import { Command } from "commander";
import { scanBounties, deepScan } from "./scanner.js";
import { renderTable, renderSummary, renderNoResults } from "./display.js";
import { recordScan } from "./store.js";

const program = new Command();

program
  .name("ghbounty")
  .description("GitHub bounty aggregator — find and track bounties across GitHub")
  .version("1.0.0");

program
  .command("scan")
  .description("Scan GitHub for open bounty issues")
  .option("--min <amount>", "Minimum bounty amount in USD", parseInt)
  .option("--lang <language>", "Filter by programming language")
  .option("--deep", "Deep scan with multiple search strategies")
  .option("--json", "Output as JSON")
  .action(async (opts) => {
    const bounties = opts.deep
      ? await deepScan(scanOpts)
      : await scanBounties(scanOpts);

    if (opts.json) {
      console.log(JSON.stringify(bounties, null, 2));
    } else {
      console.log(renderTable(bounties));
    }
  });
```

The shebang line `#!/usr/bin/env node` is mandatory — it tells the OS to run your file with Node.js when invoked as a standalone command. Without it, `npm install -g` creates a broken binary.

Two critical patterns for paid tools: always support `--json` output (so your tool can be piped into `jq` or consumed by scripts), and always write status messages to `stderr` (so `stdout` stays clean for piping). Notice how the websnap-reader's fetcher writes progress to `stderr`:

```typescript
process.stderr.write(`\x1b[90mFetching ${url}...\x1b[0m\n`);
```

This means `websnap https://example.com > article.md` captures only the markdown output, not the progress messages. Experienced developers notice and appreciate this.

## Publishing to npm

Publishing is straightforward but has gotchas.

**Step 1: Create an npm account** at npmjs.com and enable 2FA (required for publishing since 2024).

**Step 2: Login locally.**

```bash
npm login
```

**Step 3: Verify your package.** Before publishing, run `npm pack --dry-run` to see exactly what files will be included. Check that `dist/` is present and `node_modules/` is not.

**Step 4: Publish.**

```bash
npm publish --access public
```

The `--access public` flag is required for scoped packages (`@yourname/tool`). For unscoped packages like `ghbounty`, it is the default but worth being explicit.

**Step 5: Test the global install.**

```bash
npm install -g your-tool-name
your-tool-name --version
```

Set `publishConfig` in your `package.json` for consistent behavior:

```json
"publishConfig": {
  "access": "public"
}
```

A `prepublishOnly` script that runs your build step prevents the most common publishing mistake — shipping stale JavaScript from a previous build:

```json
"scripts": {
  "prepublishOnly": "npm run build"
}
```

## Listing on Gumroad: Pricing and Copywriting

npm gives you distribution. Gumroad gives you revenue. The free tier works fine to start — Gumroad takes 10% of each sale.

**Pricing strategy:** Start at $15 for a focused, single-purpose tool. $25-30 for tools with multiple commands or advanced features. Offer a "pay what you want" floor at $10 for price-sensitive buyers. Add a team license tier at $50-75. The psychology is simple: developers who expense tools to their employer do not care about $25. Solo developers who pay out of pocket appreciate the $10 floor.

**Product description formula:** Your Gumroad listing needs four sections.

1. **One-line hook.** What does this tool do in plain English? "Turn any URL into clean markdown from your terminal."

2. **Pain point.** What is the annoying alternative? "Stop copy-pasting articles into note apps. Stop fighting with browser extensions that break every update."

3. **Feature list.** Bullet points with concrete capabilities. Not "powerful parsing" but "Extracts title, author, date, reading time, and clean body text from any web page."

4. **Installation proof.** Show the one-line install command and a GIF or screenshot of the tool in action. `npm install -g websnap-reader && websnap https://example.com` should feel effortless.

The most sustainable model: keep the core open source and sell extended features — the `--deep` scan mode in ghbounty, the `--summary` AI-powered mode in websnap-reader. These premium flags check for a license key stored in `~/.config/your-tool/license.json`.

## Marketing: Dev.to, Twitter, and Hacker News

You built it. You listed it. Now people need to know it exists.

**Dev.to posts** are the highest-ROI marketing channel for CLI tools. Write a tutorial-style post titled "I built a CLI tool that [solves specific problem]" with code snippets. Dev.to posts rank well in Google and the audience is already in buying mode. Include a Gumroad link at the bottom, but make the post genuinely educational. The post itself becomes a writing sample that can lead to paid technical writing opportunities.

**Twitter/X threads** work for launch announcements. Tweet 1 is the hook ("I shipped a CLI tool that finds GitHub bounties worth $500+"), tweets 2-5 show GIFs, tweet 6 links to Gumroad. Post Tuesday through Thursday, 9-11 AM Pacific.

**Hacker News Show HN** posts can drive 500-2000 visits in a day. Frame it as "Show HN: I built a terminal tool that [interesting thing]" and link to GitHub. Put the Gumroad link in the README. HN readers who try the tool and find it useful will find the paid link. Front-page posts typically drive 10-30 sales in 48 hours.

**GitHub README as sales funnel.** Add a "Pro Features" or "Support" section that links to Gumroad. Every `npm install` is a free trial. Every user who sees premium flags in `--help` is a potential customer.

## Real Numbers: What to Expect

Here is what realistic numbers look like for a solo developer shipping CLI tools as a side project:

**Month 1 (launch):** 5-15 sales. You posted on Dev.to and Twitter. A few followers and colleagues bought it. Revenue: $75-$300.

**Month 2-3 (organic trickle):** 3-8 sales/month. npm downloads bring occasional Gumroad visitors. Google indexes your Dev.to post. Revenue: $45-$200/month.

**Month 4-6 (compounding):** 10-20 sales/month if you shipped a second tool and cross-promoted. Your Gumroad profile now shows multiple products. Revenue: $150-$500/month.

**Conversion rates:** Expect 1-3% of npm weekly downloads to visit your Gumroad page, and 5-15% of Gumroad visitors to purchase. If your tool gets 500 npm downloads/week, that is 5-15 Gumroad visitors, and 1-2 sales. At $20/sale, that is $80-$160/month from a single tool on autopilot.

**The real money is in the portfolio.** Five tools at $100/month each is $500/month. Ten tools is $1,000/month. Each tool took a weekend to build and earns passively for years.

These numbers are conservative. Breakout tools that solve acute pain points (like a Tailwind class sorter or a Docker compose validator) can do 50-100+ sales per month.

## Scaling: Building a Tool Portfolio

Once you have shipped one tool, the marginal cost of the next drops dramatically. Here is the scaling playbook:

**Reuse your architecture.** Both `websnap-reader` and `ghbounty` share identical project structure: `src/index.ts` as the Commander entry point, domain-specific modules for fetching and parsing, a formatter for output, and a store module for persistence. Copy the skeleton, swap the domain logic.

**Build in the same niche.** If your first tool helps with GitHub workflows, your second and third should too. You become "the GitHub CLI tools person." Your existing customers buy everything you ship.

**Create a monorepo or brand.** Once you have 3+ tools, consider a unified brand. A single Gumroad profile page with a $49 "all tools" bundle converts better than individual listings.

**Add recurring value.** The `ghbounty watch` command that continuously monitors for new bounties and sends desktop notifications is an example of a feature that justifies ongoing engagement and potential subscription pricing. A tool that runs once is worth $15. A tool that runs continuously and saves time every day is worth $5/month.

**Listen to your buyers.** Every Gumroad purchase includes the buyer's email. After 20+ sales, email your customers and ask: "What other CLI tools would you pay for?" Their answers are your product roadmap, pre-validated.

## Conclusion

The path from "script in my dotfiles" to "product on Gumroad" is shorter than most developers think. TypeScript plus Commander plus the fetcher-parser-formatter pattern gives you a repeatable recipe for shipping professional CLI tools in a weekend. npm gives you distribution. Gumroad gives you a checkout page with zero infrastructure.

The developers earning $500-$1,000/month from CLI tools are not writing revolutionary software. They are solving specific, annoying problems with clean implementations and consistent marketing. Start with the problem you solved for yourself last week. Package it. Ship it. Write about it. Then do it again.
