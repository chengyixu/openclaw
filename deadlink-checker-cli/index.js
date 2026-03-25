#!/usr/bin/env node

'use strict';

const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

// ─── Config ───────────────────────────────────────────────────────────────────
const CONCURRENCY = 5;
const TIMEOUT_MS = 10000;
const USER_AGENT = 'deadlink-checker-cli/1.0.0 (https://github.com/chengyixu/deadlink-checker-cli)';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function parseArgs() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    printHelp();
    process.exit(args.length === 0 ? 1 : 0);
  }

  const target = args[0];
  const verbose = args.includes('--verbose') || args.includes('-v');
  const noColor = args.includes('--no-color');
  return { target, verbose, noColor };
}

function printHelp() {
  console.log(`
deadlink-checker-cli — Find broken links in websites or markdown files

USAGE
  deadlink <url|file.md> [options]

EXAMPLES
  deadlink https://example.com
  deadlink ./README.md
  deadlink ./docs/guide.md --verbose

OPTIONS
  --verbose, -v     Show all links (including OK ones)
  --no-color        Disable colored output
  --help, -h        Show this help message

NOTES
  - Concurrency limit: ${CONCURRENCY} parallel requests
  - Timeout per request: ${TIMEOUT_MS / 1000}s
  - Website crawl stays on the same origin (no external link crawling)
  - Markdown mode checks all [text](url) and bare <url> links
`);
}

// Color helpers (pure ANSI, no deps)
function color(code, text, noColor) {
  if (noColor) return text;
  return `\x1b[${code}m${text}\x1b[0m`;
}
const green = (t, nc) => color('32', t, nc);
const red = (t, nc) => color('31', t, nc);
const yellow = (t, nc) => color('33', t, nc);
const dim = (t, nc) => color('2', t, nc);
const bold = (t, nc) => color('1', t, nc);

// ─── Link Extraction ──────────────────────────────────────────────────────────

function extractLinksFromMarkdown(content) {
  const links = new Set();

  // [text](url) syntax
  const mdLinks = [...content.matchAll(/\[([^\]]*)\]\(([^)]+)\)/g)];
  for (const m of mdLinks) {
    const href = m[2].trim().split(' ')[0]; // strip optional title
    if (href && !href.startsWith('#')) links.add(href);
  }

  // bare <url> syntax
  const bareLinks = [...content.matchAll(/<(https?:\/\/[^>]+)>/g)];
  for (const m of bareLinks) {
    links.add(m[1].trim());
  }

  // reference-style links: [text][ref] + [ref]: url
  const refDefs = [...content.matchAll(/^\[([^\]]+)\]:\s*(\S+)/gm)];
  for (const m of refDefs) {
    const href = m[2].trim();
    if (href && !href.startsWith('#')) links.add(href);
  }

  return [...links];
}

function extractLinksFromHTML(html, baseUrl) {
  const links = new Set();
  const base = new URL(baseUrl);

  // href="..." and src="..."
  const hrefMatches = [...html.matchAll(/href=["']([^"']+)["']/gi)];
  for (const m of hrefMatches) {
    try {
      const resolved = new URL(m[1], baseUrl);
      // Only follow same-origin links for crawling
      if (resolved.origin === base.origin) {
        // Strip fragment
        resolved.hash = '';
        links.add(resolved.href);
      } else if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
        // External links: check but don't crawl
        links.add(resolved.href);
      }
    } catch (_) {
      // ignore invalid URLs
    }
  }

  return [...links];
}

// ─── HTTP Checker ─────────────────────────────────────────────────────────────

function checkLink(targetUrl) {
  return new Promise((resolve) => {
    const parsed = (() => {
      try { return new URL(targetUrl); } catch (_) { return null; }
    })();

    if (!parsed || (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')) {
      resolve({ url: targetUrl, status: 'SKIP', ok: true, reason: 'non-http' });
      return;
    }

    const lib = parsed.protocol === 'https:' ? https : http;
    const options = {
      method: 'HEAD',
      hostname: parsed.hostname,
      port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
      path: parsed.pathname + parsed.search,
      headers: {
        'User-Agent': USER_AGENT,
        'Accept': '*/*',
      },
      timeout: TIMEOUT_MS,
    };

    let responded = false;

    const req = lib.request(options, (res) => {
      responded = true;
      const status = res.statusCode;
      res.resume(); // drain

      // Some servers don't support HEAD — retry with GET on 405
      if (status === 405) {
        checkLinkGET(targetUrl).then(resolve);
        return;
      }

      const ok = status >= 200 && status < 400;
      resolve({ url: targetUrl, status, ok, reason: ok ? 'ok' : `HTTP ${status}` });
    });

    req.on('timeout', () => {
      responded = true;
      req.destroy();
      resolve({ url: targetUrl, status: 'TIMEOUT', ok: false, reason: 'Request timed out' });
    });

    req.on('error', (err) => {
      if (responded) return;
      responded = true;
      resolve({ url: targetUrl, status: 'ERROR', ok: false, reason: err.message });
    });

    req.end();
  });
}

function checkLinkGET(targetUrl) {
  return new Promise((resolve) => {
    const parsed = new URL(targetUrl);
    const lib = parsed.protocol === 'https:' ? https : http;
    const options = {
      method: 'GET',
      hostname: parsed.hostname,
      port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
      path: parsed.pathname + parsed.search,
      headers: {
        'User-Agent': USER_AGENT,
        'Accept': '*/*',
        'Range': 'bytes=0-0', // avoid downloading full body
      },
      timeout: TIMEOUT_MS,
    };

    let responded = false;

    const req = lib.request(options, (res) => {
      responded = true;
      const status = res.statusCode;
      res.resume();
      const ok = status >= 200 && status < 400;
      resolve({ url: targetUrl, status, ok, reason: ok ? 'ok' : `HTTP ${status}` });
    });

    req.on('timeout', () => {
      responded = true;
      req.destroy();
      resolve({ url: targetUrl, status: 'TIMEOUT', ok: false, reason: 'Request timed out' });
    });

    req.on('error', (err) => {
      if (responded) return;
      responded = true;
      resolve({ url: targetUrl, status: 'ERROR', ok: false, reason: err.message });
    });

    req.end();
  });
}

// ─── Concurrency Pool ─────────────────────────────────────────────────────────

async function checkAll(links, { verbose, noColor, onProgress }) {
  const results = [];
  let idx = 0;
  let done = 0;
  const total = links.length;

  async function worker() {
    while (idx < links.length) {
      const link = links[idx++];
      const result = await checkLink(link);
      results.push(result);
      done++;
      onProgress(done, total, result);
    }
  }

  const workers = Array.from({ length: Math.min(CONCURRENCY, links.length) }, () => worker());
  await Promise.all(workers);

  return results;
}

// ─── Website Crawl Mode ───────────────────────────────────────────────────────

async function fetchHTML(targetUrl) {
  return new Promise((resolve) => {
    const parsed = (() => {
      try { return new URL(targetUrl); } catch (_) { return null; }
    })();
    if (!parsed) return resolve(null);

    const lib = parsed.protocol === 'https:' ? https : http;
    const options = {
      method: 'GET',
      hostname: parsed.hostname,
      port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
      path: parsed.pathname + parsed.search,
      headers: { 'User-Agent': USER_AGENT, 'Accept': 'text/html' },
      timeout: TIMEOUT_MS,
    };

    let body = '';
    const req = lib.request(options, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        // Follow redirect once
        try {
          const redirectUrl = new URL(res.headers.location, targetUrl).href;
          fetchHTML(redirectUrl).then(resolve);
        } catch (_) {
          resolve(null);
        }
        return;
      }
      res.setEncoding('utf8');
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => resolve(body));
    });
    req.on('error', () => resolve(null));
    req.on('timeout', () => { req.destroy(); resolve(null); });
    req.end();
  });
}

async function crawlWebsite(startUrl, { noColor }) {
  const base = new URL(startUrl);
  const visited = new Set();
  const allLinks = new Set();
  const toVisit = [startUrl];

  process.stdout.write(dim(`Crawling ${base.origin} ...\n`, noColor));

  while (toVisit.length > 0) {
    const current = toVisit.shift();
    const normalised = (() => {
      try {
        const u = new URL(current);
        u.hash = '';
        return u.href;
      } catch (_) { return current; }
    })();

    if (visited.has(normalised)) continue;
    visited.add(normalised);

    process.stdout.write(dim(`  Fetching ${normalised}\n`, noColor));
    const html = await fetchHTML(normalised);
    if (!html) continue;

    const links = extractLinksFromHTML(html, normalised);
    for (const link of links) {
      allLinks.add(link);
      try {
        const lu = new URL(link);
        lu.hash = '';
        if (lu.origin === base.origin && !visited.has(lu.href)) {
          toVisit.push(lu.href);
        }
      } catch (_) {}
    }
  }

  return [...allLinks];
}

// ─── Progress Bar ─────────────────────────────────────────────────────────────

function makeProgressHandler(noColor) {
  let dots = 0;
  const WIDTH = 40;

  return function onProgress(done, total, result) {
    const pct = Math.floor((done / total) * WIDTH);
    const bar = '█'.repeat(pct) + '░'.repeat(WIDTH - pct);
    const pctStr = String(Math.floor((done / total) * 100)).padStart(3) + '%';

    if (!result.ok && result.status !== 'SKIP') {
      // Print broken link immediately
      process.stdout.write('\r' + ' '.repeat(60) + '\r');
      const statusStr = String(result.status).padEnd(7);
      console.log(red(`  ✗ [${statusStr}] ${result.url}`, noColor) + dim(` — ${result.reason}`, noColor));
    } else {
      // Update progress bar in place
      process.stdout.write(`\r[${bar}] ${pctStr}  ${done}/${total} `);
    }

    if (done === total) {
      process.stdout.write('\r' + ' '.repeat(60) + '\r');
    }
  };
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  const { target, verbose, noColor } = parseArgs();

  let links = [];
  let mode = '';

  // Detect mode: URL vs file
  if (target.startsWith('http://') || target.startsWith('https://')) {
    mode = 'website';
    console.log(bold(`\ndeadlink-checker-cli`, noColor) + ` — Website mode: ${target}\n`);
    links = await crawlWebsite(target, { noColor });
  } else {
    mode = 'markdown';
    const filePath = path.resolve(target);
    if (!fs.existsSync(filePath)) {
      console.error(red(`Error: File not found: ${filePath}`, noColor));
      process.exit(1);
    }
    const content = fs.readFileSync(filePath, 'utf8');
    links = extractLinksFromMarkdown(content);
    console.log(bold(`\ndeadlink-checker-cli`, noColor) + ` — Markdown mode: ${filePath}\n`);
  }

  // Filter to only http(s) links
  const httpLinks = links.filter(l => l.startsWith('http://') || l.startsWith('https://'));
  // Deduplicate
  const uniqueLinks = [...new Set(httpLinks)];

  if (uniqueLinks.length === 0) {
    console.log(yellow('No HTTP/HTTPS links found.', noColor));
    process.exit(0);
  }

  console.log(dim(`Found ${uniqueLinks.length} unique link(s). Checking with concurrency=${CONCURRENCY}...\n`, noColor));

  const onProgress = makeProgressHandler(noColor);
  const results = await checkAll(uniqueLinks, { verbose, noColor, onProgress });

  // ─── Summary ───────────────────────────────────────────────────────────────
  const broken = results.filter(r => !r.ok && r.status !== 'SKIP');
  const ok = results.filter(r => r.ok && r.status !== 'SKIP');
  const skipped = results.filter(r => r.status === 'SKIP');

  console.log('\n' + bold('─── Results ───────────────────────────────────────────────', noColor));
  console.log(`  Checked : ${results.length}`);
  console.log(green(`  OK      : ${ok.length}`, noColor));
  console.log(red(`  Broken  : ${broken.length}`, noColor));
  if (skipped.length > 0) console.log(dim(`  Skipped : ${skipped.length} (non-http)`, noColor));

  if (verbose && ok.length > 0) {
    console.log('\n' + bold('OK links:', noColor));
    for (const r of ok) {
      console.log(green(`  ✓ [${String(r.status).padEnd(3)}] ${r.url}`, noColor));
    }
  }

  if (broken.length > 0) {
    console.log('\n' + bold('Broken links:', noColor));
    for (const r of broken) {
      console.log(red(`  ✗ [${String(r.status).padEnd(7)}] ${r.url}`, noColor));
      console.log(dim(`         Reason: ${r.reason}`, noColor));
    }
    console.log('');
    process.exit(1); // non-zero exit = broken links found (useful for CI)
  } else {
    console.log(green('\n  All links are alive!', noColor));
    console.log('');
    process.exit(0);
  }
}

main().catch(err => {
  console.error('Fatal error:', err.message);
  process.exit(2);
});
