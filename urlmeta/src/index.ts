#!/usr/bin/env node

import { Command } from "commander";
import chalk from "chalk";
import fetch from "node-fetch";
import * as cheerio from "cheerio";

const VERSION = "1.0.0";

// ── Types ────────────────────────────────────────────────────────────

interface UrlMetadata {
  url: string;
  canonicalUrl: string | null;
  title: string | null;
  description: string | null;
  language: string | null;
  author: string | null;
  publishedDate: string | null;
  modifiedDate: string | null;
  // Open Graph
  ogTitle: string | null;
  ogDescription: string | null;
  ogImage: string | null;
  ogType: string | null;
  ogSiteName: string | null;
  ogUrl: string | null;
  ogLocale: string | null;
  // Twitter Card
  twitterCard: string | null;
  twitterTitle: string | null;
  twitterDescription: string | null;
  twitterImage: string | null;
  twitterSite: string | null;
  twitterCreator: string | null;
  // Technical
  favicon: string | null;
  charset: string | null;
  viewport: string | null;
  robots: string | null;
  generator: string | null;
  themeColor: string | null;
  // Content
  wordCount: number;
  h1: string | null;
  h1Count: number;
  h2Count: number;
  imageCount: number;
  linkCount: number;
  // Schema.org
  schemaType: string | null;
  schemaName: string | null;
  schemaDescription: string | null;
  // Performance
  responseTime: number;
  statusCode: number;
  contentLength: string | null;
  contentType: string | null;
}

// ── Extraction ───────────────────────────────────────────────────────

function getMeta($: cheerio.CheerioAPI, name: string): string | null {
  return (
    $(`meta[name="${name}"]`).attr("content") ||
    $(`meta[name="${name.toLowerCase()}"]`).attr("content") ||
    $(`meta[property="${name}"]`).attr("content") ||
    null
  );
}

function getOg($: cheerio.CheerioAPI, property: string): string | null {
  return (
    $(`meta[property="og:${property}"]`).attr("content") ||
    $(`meta[property="OG:${property}"]`).attr("content") ||
    null
  );
}

function getTwitter($: cheerio.CheerioAPI, name: string): string | null {
  return (
    $(`meta[name="twitter:${name}"]`).attr("content") ||
    $(`meta[property="twitter:${name}"]`).attr("content") ||
    null
  );
}

function resolveUrl(base: string, relative: string | null): string | null {
  if (!relative) return null;
  try {
    return new URL(relative, base).href;
  } catch {
    return relative;
  }
}

function extractFavicon($: cheerio.CheerioAPI, baseUrl: string): string | null {
  const selectors = [
    'link[rel="icon"]',
    'link[rel="shortcut icon"]',
    'link[rel="apple-touch-icon"]',
    'link[rel="apple-touch-icon-precomposed"]',
  ];
  for (const sel of selectors) {
    const href = $(sel).attr("href");
    if (href) return resolveUrl(baseUrl, href);
  }
  // Default favicon location
  try {
    const u = new URL(baseUrl);
    return `${u.origin}/favicon.ico`;
  } catch {
    return null;
  }
}

function extractSchemaOrg($: cheerio.CheerioAPI): {
  type: string | null;
  name: string | null;
  description: string | null;
} {
  const result = { type: null as string | null, name: null as string | null, description: null as string | null };
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const text = $(el).html();
      if (!text) return;
      const json = JSON.parse(text);
      const obj = Array.isArray(json) ? json[0] : json;
      if (obj) {
        if (!result.type && obj["@type"]) result.type = Array.isArray(obj["@type"]) ? obj["@type"][0] : obj["@type"];
        if (!result.name && obj.name) result.name = obj.name;
        if (!result.description && obj.description) result.description = obj.description;
      }
    } catch {
      // ignore malformed JSON-LD
    }
  });
  return result;
}

function countWords($: cheerio.CheerioAPI): number {
  // Remove script, style, and hidden elements
  const clone = $.root().clone();
  clone.find("script, style, noscript, svg, nav, footer, header").remove();
  const text = clone.text();
  const words = text
    .replace(/\s+/g, " ")
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0);
  return words.length;
}

async function extractMetadata(url: string, timeout: number, userAgent: string): Promise<UrlMetadata> {
  // Ensure URL has protocol
  if (!/^https?:\/\//i.test(url)) {
    url = "https://" + url;
  }

  const start = Date.now();

  const response = await fetch(url, {
    headers: {
      "User-Agent": userAgent,
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.5",
    },
    timeout,
    redirect: "follow",
  });

  const responseTime = Date.now() - start;
  const html = await response.text();
  const $ = cheerio.load(html);

  const schema = extractSchemaOrg($);

  const meta: UrlMetadata = {
    url: response.url || url,
    canonicalUrl: $('link[rel="canonical"]').attr("href") || getOg($, "url") || null,
    title: $("title").first().text().trim() || null,
    description: getMeta($, "description") || getMeta($, "Description") || null,
    language: $("html").attr("lang") || getMeta($, "language") || getOg($, "locale") || null,
    author:
      getMeta($, "author") ||
      getMeta($, "article:author") ||
      $('a[rel="author"]').first().text().trim() ||
      null,
    publishedDate:
      getMeta($, "article:published_time") ||
      getMeta($, "datePublished") ||
      getMeta($, "date") ||
      getMeta($, "DC.date.issued") ||
      $("time[datetime]").first().attr("datetime") ||
      null,
    modifiedDate:
      getMeta($, "article:modified_time") ||
      getMeta($, "dateModified") ||
      null,

    // Open Graph
    ogTitle: getOg($, "title"),
    ogDescription: getOg($, "description"),
    ogImage: resolveUrl(url, getOg($, "image")),
    ogType: getOg($, "type"),
    ogSiteName: getOg($, "site_name"),
    ogUrl: getOg($, "url"),
    ogLocale: getOg($, "locale"),

    // Twitter Card
    twitterCard: getTwitter($, "card"),
    twitterTitle: getTwitter($, "title"),
    twitterDescription: getTwitter($, "description"),
    twitterImage: resolveUrl(url, getTwitter($, "image")),
    twitterSite: getTwitter($, "site"),
    twitterCreator: getTwitter($, "creator"),

    // Technical
    favicon: extractFavicon($, url),
    charset:
      $("meta[charset]").attr("charset") ||
      $('meta[http-equiv="Content-Type"]')
        .attr("content")
        ?.match(/charset=([^\s;]+)/)?.[1] ||
      null,
    viewport: getMeta($, "viewport"),
    robots: getMeta($, "robots"),
    generator: getMeta($, "generator"),
    themeColor: getMeta($, "theme-color"),

    // Content stats
    wordCount: countWords($),
    h1: $("h1").first().text().trim() || null,
    h1Count: $("h1").length,
    h2Count: $("h2").length,
    imageCount: $("img").length,
    linkCount: $("a[href]").length,

    // Schema.org
    schemaType: schema.type,
    schemaName: schema.name,
    schemaDescription: schema.description,

    // Performance
    responseTime,
    statusCode: response.status,
    contentLength: response.headers.get("content-length"),
    contentType: response.headers.get("content-type"),
  };

  return meta;
}

// ── Display ──────────────────────────────────────────────────────────

function truncate(str: string | null, max: number): string {
  if (!str) return chalk.dim("—");
  if (str.length <= max) return str;
  return str.substring(0, max - 1) + "\u2026";
}

function printTable(meta: UrlMetadata): void {
  const label = (text: string) => chalk.bold.cyan(text.padEnd(22));
  const val = (v: string | number | null, maxLen = 80) => {
    if (v === null || v === undefined) return chalk.dim("—");
    if (typeof v === "number") return chalk.yellow(String(v));
    return truncate(v, maxLen);
  };
  const good = (v: string | null) => (v ? chalk.green(truncate(v, 80)) : chalk.red("missing"));
  const warn = (v: string | null) => (v ? chalk.yellow(truncate(v, 80)) : chalk.dim("—"));

  console.log();
  console.log(chalk.bold.white("  URL Metadata Report"));
  console.log(chalk.dim("  " + "─".repeat(70)));

  // Basic
  console.log();
  console.log(chalk.bold.white("  BASIC"));
  console.log(`  ${label("URL")}${val(meta.url)}`);
  console.log(`  ${label("Canonical")}${val(meta.canonicalUrl)}`);
  console.log(`  ${label("Title")}${good(meta.title)}`);
  console.log(`  ${label("Description")}${good(meta.description)}`);
  console.log(`  ${label("Language")}${val(meta.language)}`);
  console.log(`  ${label("Author")}${val(meta.author)}`);
  console.log(`  ${label("Published")}${val(meta.publishedDate)}`);
  console.log(`  ${label("Modified")}${val(meta.modifiedDate)}`);
  console.log(`  ${label("Favicon")}${val(meta.favicon)}`);

  // Open Graph
  console.log();
  console.log(chalk.bold.white("  OPEN GRAPH"));
  console.log(`  ${label("og:title")}${good(meta.ogTitle)}`);
  console.log(`  ${label("og:description")}${good(meta.ogDescription)}`);
  console.log(`  ${label("og:image")}${good(meta.ogImage)}`);
  console.log(`  ${label("og:type")}${val(meta.ogType)}`);
  console.log(`  ${label("og:site_name")}${val(meta.ogSiteName)}`);
  console.log(`  ${label("og:url")}${val(meta.ogUrl)}`);
  console.log(`  ${label("og:locale")}${val(meta.ogLocale)}`);

  // Twitter Card
  console.log();
  console.log(chalk.bold.white("  TWITTER CARD"));
  console.log(`  ${label("twitter:card")}${warn(meta.twitterCard)}`);
  console.log(`  ${label("twitter:title")}${warn(meta.twitterTitle)}`);
  console.log(`  ${label("twitter:description")}${warn(meta.twitterDescription)}`);
  console.log(`  ${label("twitter:image")}${warn(meta.twitterImage)}`);
  console.log(`  ${label("twitter:site")}${warn(meta.twitterSite)}`);
  console.log(`  ${label("twitter:creator")}${warn(meta.twitterCreator)}`);

  // Content Stats
  console.log();
  console.log(chalk.bold.white("  CONTENT"));
  console.log(`  ${label("Word Count")}${val(meta.wordCount)}`);
  console.log(`  ${label("H1")}${val(meta.h1)}`);
  console.log(`  ${label("H1 Count")}${meta.h1Count === 1 ? chalk.green("1") : chalk.yellow(String(meta.h1Count))}`);
  console.log(`  ${label("H2 Count")}${val(meta.h2Count)}`);
  console.log(`  ${label("Images")}${val(meta.imageCount)}`);
  console.log(`  ${label("Links")}${val(meta.linkCount)}`);

  // Schema.org
  if (meta.schemaType || meta.schemaName) {
    console.log();
    console.log(chalk.bold.white("  SCHEMA.ORG"));
    console.log(`  ${label("Type")}${val(meta.schemaType)}`);
    console.log(`  ${label("Name")}${val(meta.schemaName)}`);
    console.log(`  ${label("Description")}${val(meta.schemaDescription)}`);
  }

  // Technical
  console.log();
  console.log(chalk.bold.white("  TECHNICAL"));
  console.log(`  ${label("Status")}${meta.statusCode === 200 ? chalk.green("200") : chalk.yellow(String(meta.statusCode))}`);
  console.log(`  ${label("Response Time")}${val(meta.responseTime + "ms")}`);
  console.log(`  ${label("Content-Type")}${val(meta.contentType)}`);
  console.log(`  ${label("Content-Length")}${meta.contentLength ? val(formatBytes(parseInt(meta.contentLength))) : chalk.dim("—")}`);
  console.log(`  ${label("Charset")}${val(meta.charset)}`);
  console.log(`  ${label("Viewport")}${val(meta.viewport)}`);
  console.log(`  ${label("Robots")}${val(meta.robots)}`);
  console.log(`  ${label("Generator")}${val(meta.generator)}`);
  console.log(`  ${label("Theme Color")}${val(meta.themeColor)}`);

  // SEO Score
  console.log();
  console.log(chalk.dim("  " + "─".repeat(70)));
  const score = computeSeoScore(meta);
  const scoreColor = score >= 80 ? chalk.green : score >= 50 ? chalk.yellow : chalk.red;
  console.log(`  ${chalk.bold("SEO Score:")} ${scoreColor(score + "/100")}  ${getSeoGrade(score)}`);
  const issues = getSeoIssues(meta);
  if (issues.length > 0) {
    console.log();
    console.log(chalk.bold.red("  Issues:"));
    issues.forEach((issue) => console.log(chalk.red(`    - ${issue}`)));
  }
  console.log();
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
}

function computeSeoScore(meta: UrlMetadata): number {
  let score = 0;
  const max = 100;

  // Title (15 points)
  if (meta.title) {
    score += 10;
    if (meta.title.length >= 30 && meta.title.length <= 60) score += 5;
    else if (meta.title.length > 0) score += 2;
  }

  // Description (15 points)
  if (meta.description) {
    score += 10;
    if (meta.description.length >= 120 && meta.description.length <= 160) score += 5;
    else if (meta.description.length > 0) score += 2;
  }

  // Open Graph (20 points)
  if (meta.ogTitle) score += 5;
  if (meta.ogDescription) score += 5;
  if (meta.ogImage) score += 7;
  if (meta.ogType) score += 3;

  // Twitter Card (10 points)
  if (meta.twitterCard) score += 4;
  if (meta.twitterTitle) score += 3;
  if (meta.twitterImage) score += 3;

  // Canonical URL (10 points)
  if (meta.canonicalUrl) score += 10;

  // H1 (10 points)
  if (meta.h1Count === 1) score += 10;
  else if (meta.h1Count > 1) score += 3;

  // Language (5 points)
  if (meta.language) score += 5;

  // Favicon (5 points)
  if (meta.favicon) score += 5;

  // Viewport (5 points)
  if (meta.viewport) score += 5;

  // Performance (5 points)
  if (meta.responseTime < 1000) score += 5;
  else if (meta.responseTime < 3000) score += 3;
  else if (meta.responseTime < 5000) score += 1;

  return Math.min(score, max);
}

function getSeoGrade(score: number): string {
  if (score >= 90) return chalk.green.bold("A+");
  if (score >= 80) return chalk.green("A");
  if (score >= 70) return chalk.yellow("B");
  if (score >= 60) return chalk.yellow("C");
  if (score >= 50) return chalk.red("D");
  return chalk.red.bold("F");
}

function getSeoIssues(meta: UrlMetadata): string[] {
  const issues: string[] = [];
  if (!meta.title) issues.push("Missing page title");
  else if (meta.title.length > 60) issues.push(`Title too long (${meta.title.length} chars, recommended: 30-60)`);
  else if (meta.title.length < 30) issues.push(`Title too short (${meta.title.length} chars, recommended: 30-60)`);

  if (!meta.description) issues.push("Missing meta description");
  else if (meta.description.length > 160) issues.push(`Description too long (${meta.description.length} chars, recommended: 120-160)`);
  else if (meta.description.length < 70) issues.push(`Description too short (${meta.description.length} chars, recommended: 120-160)`);

  if (!meta.ogTitle) issues.push("Missing og:title");
  if (!meta.ogDescription) issues.push("Missing og:description");
  if (!meta.ogImage) issues.push("Missing og:image — link previews will have no image");
  if (!meta.twitterCard) issues.push("Missing twitter:card");
  if (!meta.canonicalUrl) issues.push("Missing canonical URL");
  if (meta.h1Count === 0) issues.push("No H1 heading found");
  if (meta.h1Count > 1) issues.push(`Multiple H1 headings (${meta.h1Count}) — should have exactly 1`);
  if (!meta.language) issues.push("Missing lang attribute on <html>");
  if (!meta.viewport) issues.push("Missing viewport meta tag — page may not be mobile-friendly");
  if (meta.responseTime > 3000) issues.push(`Slow response (${meta.responseTime}ms)`);

  return issues;
}

function printBatchSummary(results: { url: string; meta?: UrlMetadata; error?: string }[]): void {
  console.log();
  console.log(chalk.bold.white("  Batch Summary"));
  console.log(chalk.dim("  " + "─".repeat(90)));

  const header = `  ${"URL".padEnd(35)} ${"Title".padEnd(25)} ${"SEO".padEnd(6)} ${"Time".padEnd(8)} Status`;
  console.log(chalk.bold(header));
  console.log(chalk.dim("  " + "─".repeat(90)));

  for (const r of results) {
    if (r.error) {
      console.log(`  ${chalk.red(truncate(r.url, 35).padEnd(35))} ${chalk.red(r.error)}`);
    } else if (r.meta) {
      const score = computeSeoScore(r.meta);
      const scoreColor = score >= 80 ? chalk.green : score >= 50 ? chalk.yellow : chalk.red;
      console.log(
        `  ${truncate(r.url, 35).padEnd(35)} ${truncate(r.meta.title, 25).padEnd(25)} ${scoreColor(String(score).padEnd(6))} ${chalk.dim((r.meta.responseTime + "ms").padEnd(8))} ${r.meta.statusCode === 200 ? chalk.green("200") : chalk.yellow(String(r.meta.statusCode))}`
      );
    }
  }
  console.log(chalk.dim("  " + "─".repeat(90)));
  console.log();
}

// ── CLI ──────────────────────────────────────────────────────────────

const program = new Command();

program
  .name("urlmeta")
  .description(
    "Extract metadata from any URL — titles, descriptions, Open Graph, Twitter Cards, favicons, SEO score, and more."
  )
  .version(VERSION)
  .argument("<urls...>", "one or more URLs to analyze")
  .option("-j, --json", "output as JSON")
  .option("-c, --compact", "compact JSON output (no indentation)")
  .option("-t, --timeout <ms>", "request timeout in milliseconds", "10000")
  .option(
    "-a, --user-agent <string>",
    "custom User-Agent string",
    "Mozilla/5.0 (compatible; urlmeta-cli/1.0; +https://www.npmjs.com/package/urlmeta-cli)"
  )
  .option("-s, --summary", "show only batch summary table (for multiple URLs)")
  .action(async (urls: string[], options) => {
    const timeout = parseInt(options.timeout, 10);
    const userAgent = options.userAgent;
    const results: { url: string; meta?: UrlMetadata; error?: string }[] = [];

    for (const url of urls) {
      try {
        const meta = await extractMetadata(url, timeout, userAgent);
        results.push({ url, meta });
      } catch (err: any) {
        const message = err.code === "ENOTFOUND"
          ? "DNS lookup failed"
          : err.type === "request-timeout"
          ? "Request timed out"
          : err.message || "Unknown error";
        results.push({ url, error: message });
      }
    }

    // JSON output
    if (options.json) {
      const data = results.length === 1 ? (results[0].meta || { error: results[0].error }) : results;
      const indent = options.compact ? 0 : 2;
      console.log(JSON.stringify(data, null, indent));
      return;
    }

    // Table output
    if (results.length === 1) {
      const r = results[0];
      if (r.error) {
        console.error(chalk.red(`\n  Error: ${r.error} (${r.url})\n`));
        process.exit(1);
      } else if (r.meta) {
        printTable(r.meta);
      }
    } else {
      // Multi-URL mode
      if (options.summary) {
        printBatchSummary(results);
      } else {
        for (const r of results) {
          if (r.error) {
            console.error(chalk.red(`\n  Error: ${r.error} (${r.url})`));
          } else if (r.meta) {
            printTable(r.meta);
          }
        }
        printBatchSummary(results);
      }
    }
  });

program.parse(process.argv);
