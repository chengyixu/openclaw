#!/usr/bin/env node

'use strict';

const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

// ANSI color codes
const RED = '\x1b[31m';
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const CYAN = '\x1b[36m';
const BOLD = '\x1b[1m';
const RESET = '\x1b[0m';
const DIM = '\x1b[2m';

// Parse CLI arguments
function parseArgs(argv) {
  const args = argv.slice(2);
  const opts = {
    target: null,
    depth: 1,
    timeout: 10000,
    dir: null,
    concurrency: 5,
    verbose: false,
  };

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--depth' || a === '-d') {
      opts.depth = parseInt(args[++i], 10) || 1;
    } else if (a === '--timeout' || a === '-t') {
      opts.timeout = parseInt(args[++i], 10) || 10000;
    } else if (a === '--dir') {
      opts.dir = args[++i];
    } else if (a === '--concurrency' || a === '-c') {
      opts.concurrency = parseInt(args[++i], 10) || 5;
    } else if (a === '--verbose' || a === '-v') {
      opts.verbose = true;
    } else if (a === '--help' || a === '-h') {
      printHelp();
      process.exit(0);
    } else if (!a.startsWith('-')) {
      opts.target = a;
    }
  }

  return opts;
}

function printHelp() {
  console.log(`
${BOLD}deadlink-checker-cli${RESET} — Find broken links in websites and markdown files

${BOLD}USAGE${RESET}
  deadlink <url>                  Crawl a website and check all links
  deadlink <file.md>              Check all links in a markdown file
  deadlink --dir <path>           Check all .md files in a directory

${BOLD}OPTIONS${RESET}
  --depth,       -d <n>     Crawl depth for website URLs (default: 1)
  --timeout,     -t <ms>    Request timeout in ms (default: 10000)
  --concurrency, -c <n>     Max concurrent requests (default: 5)
  --verbose,     -v         Show OK links too
  --help,        -h         Show this help

${BOLD}EXAMPLES${RESET}
  deadlink https://example.com
  deadlink https://example.com --depth 2
  deadlink README.md
  deadlink README.md --timeout 5000
  deadlink --dir ./docs
  deadlink https://example.com --verbose

${BOLD}EXIT CODES${RESET}
  0  All links OK
  1  One or more broken links found

${BOLD}CI USAGE (GitHub Actions)${RESET}
  - name: Check broken links
    run: npx deadlink-checker-cli README.md
`);
}

// Fetch a URL with redirect following (up to maxRedirects hops)
function fetchUrl(rawUrl, timeout, method = 'HEAD', maxRedirects = 3) {
  return new Promise((resolve) => {
    if (maxRedirects < 0) {
      return resolve({ status: 'error', code: 0, message: 'Too many redirects' });
    }

    let parsedUrl;
    try {
      parsedUrl = new url.URL(rawUrl);
    } catch {
      return resolve({ status: 'error', code: 0, message: 'Invalid URL' });
    }

    const lib = parsedUrl.protocol === 'https:' ? https : http;
    const options = {
      hostname: parsedUrl.hostname,
      port: parsedUrl.port || (parsedUrl.protocol === 'https:' ? 443 : 80),
      path: parsedUrl.pathname + parsedUrl.search,
      method,
      timeout,
      headers: {
        'User-Agent': 'deadlink-checker-cli/1.0.0 (https://github.com/chengyixu/deadlink-checker-cli)',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
    };

    const req = lib.request(options, (res) => {
      const code = res.statusCode;
      // Follow redirects
      if ((code === 301 || code === 302 || code === 303 || code === 307 || code === 308)
          && res.headers.location) {
        let loc = res.headers.location;
        // Resolve relative redirects
        if (!loc.startsWith('http')) {
          loc = new url.URL(loc, rawUrl).href;
        }
        res.resume(); // consume body
        return resolve(fetchUrl(loc, timeout, method, maxRedirects - 1));
      }

      res.resume(); // consume body so socket is released
      if (code >= 200 && code < 400) {
        resolve({ status: 'ok', code });
      } else {
        resolve({ status: 'broken', code, message: `HTTP ${code}` });
      }
    });

    req.on('timeout', () => {
      req.destroy();
      resolve({ status: 'error', code: 0, message: 'Timeout' });
    });

    req.on('error', (err) => {
      // On HEAD 405 Method Not Allowed, retry with GET
      if (method === 'HEAD') {
        return resolve(fetchUrl(rawUrl, timeout, 'GET', maxRedirects));
      }
      resolve({ status: 'error', code: 0, message: err.message });
    });

    req.end();
  });
}

// Fetch HTML body of a page
function fetchBody(rawUrl, timeout) {
  return new Promise((resolve) => {
    let parsedUrl;
    try {
      parsedUrl = new url.URL(rawUrl);
    } catch {
      return resolve('');
    }

    const lib = parsedUrl.protocol === 'https:' ? https : http;
    const options = {
      hostname: parsedUrl.hostname,
      port: parsedUrl.port || (parsedUrl.protocol === 'https:' ? 443 : 80),
      path: parsedUrl.pathname + parsedUrl.search,
      method: 'GET',
      timeout,
      headers: {
        'User-Agent': 'deadlink-checker-cli/1.0.0',
        'Accept': 'text/html',
      },
    };

    const req = lib.request(options, (res) => {
      if ((res.statusCode === 301 || res.statusCode === 302 ||
           res.statusCode === 303 || res.statusCode === 307 || res.statusCode === 308)
          && res.headers.location) {
        res.resume();
        let loc = res.headers.location;
        if (!loc.startsWith('http')) loc = new url.URL(loc, rawUrl).href;
        return resolve(fetchBody(loc, timeout));
      }

      let data = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => resolve(data));
    });

    req.on('timeout', () => { req.destroy(); resolve(''); });
    req.on('error', () => resolve(''));
    req.end();
  });
}

// Extract all href links from HTML
function extractHtmlLinks(html, baseUrl) {
  const links = new Set();
  // href="..." and src="..."
  const hrefRe = /href=["']([^"'#][^"']*?)["']/gi;
  let m;
  while ((m = hrefRe.exec(html)) !== null) {
    try {
      const abs = new url.URL(m[1], baseUrl).href;
      links.add(abs);
    } catch {}
  }
  return [...links];
}

// Extract links from markdown content
function extractMarkdownLinks(content) {
  const links = new Set();
  // [text](url)
  const mdRe = /\[([^\]]*)\]\(([^)]+)\)/g;
  let m;
  while ((m = mdRe.exec(content)) !== null) {
    links.add(m[2].split(' ')[0].trim()); // strip optional title
  }
  // <url>
  const rawRe = /<(https?:\/\/[^>]+)>/g;
  while ((m = rawRe.exec(content)) !== null) {
    links.add(m[1]);
  }
  // bare reference links: [text][ref] — skip, need definitions
  return [...links];
}

// Filter out non-http links
function isCheckable(link) {
  if (!link) return false;
  if (link.startsWith('mailto:')) return false;
  if (link.startsWith('tel:')) return false;
  if (link.startsWith('#')) return false;
  if (link.startsWith('javascript:')) return false;
  if (link.startsWith('data:')) return false;
  try {
    const u = new url.URL(link);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

// Run tasks in batches of concurrency
async function batchRun(tasks, concurrency) {
  const results = [];
  for (let i = 0; i < tasks.length; i += concurrency) {
    const batch = tasks.slice(i, i + concurrency);
    const batchResults = await Promise.all(batch.map(t => t()));
    results.push(...batchResults);
  }
  return results;
}

// Check a list of links; returns array of result objects
async function checkLinks(links, timeout, concurrency, cache, verbose, sourceLabel) {
  const toCheck = links.filter(isCheckable).filter(l => !cache.has(l));
  const skipped = links.length - toCheck.length;

  let broken = 0;
  let ok = 0;

  const tasks = toCheck.map(link => async () => {
    cache.add(link);
    const result = await fetchUrl(link, timeout);
    if (result.status === 'ok') {
      ok++;
      if (verbose) {
        console.log(`  ${GREEN}OK${RESET}     ${DIM}${link}${RESET}`);
      }
    } else {
      broken++;
      const label = result.status === 'error' ? `${RED}ERROR${RESET} ` : `${RED}BROKEN${RESET}`;
      console.log(`  ${label} ${link} ${DIM}(${result.message || result.code})${RESET}`);
    }
    return result;
  });

  await batchRun(tasks, concurrency);

  return { ok, broken, skipped: skipped + (links.length - links.filter(isCheckable).length) };
}

// Crawl a website up to `depth` levels deep
async function crawlSite(startUrl, depth, timeout, concurrency, verbose) {
  const visited = new Set();
  const cache = new Set();
  const queue = [{ pageUrl: startUrl, level: 0 }];
  let totalOk = 0, totalBroken = 0, totalSkipped = 0;

  const baseOrigin = new url.URL(startUrl).origin;

  while (queue.length > 0) {
    const { pageUrl, level } = queue.shift();
    if (visited.has(pageUrl)) continue;
    visited.add(pageUrl);

    console.log(`\n${CYAN}${BOLD}Checking page:${RESET} ${pageUrl} ${DIM}(depth ${level})${RESET}`);
    const html = await fetchBody(pageUrl, timeout);
    if (!html) {
      console.log(`  ${YELLOW}Could not fetch page body${RESET}`);
      continue;
    }

    const allLinks = extractHtmlLinks(html, pageUrl);
    const { ok, broken, skipped } = await checkLinks(allLinks, timeout, concurrency, cache, verbose, pageUrl);
    totalOk += ok;
    totalBroken += broken;
    totalSkipped += skipped;

    // Queue same-origin links for deeper crawl
    if (level < depth) {
      for (const link of allLinks) {
        try {
          const lu = new url.URL(link);
          if (lu.origin === baseOrigin && !visited.has(link) && !link.includes('#')) {
            queue.push({ pageUrl: link, level: level + 1 });
          }
        } catch {}
      }
    }
  }

  return { ok: totalOk, broken: totalBroken, skipped: totalSkipped };
}

// Check a single markdown file
async function checkMarkdownFile(filePath, timeout, concurrency, verbose) {
  const absPath = path.resolve(filePath);
  if (!fs.existsSync(absPath)) {
    console.error(`${RED}File not found:${RESET} ${absPath}`);
    process.exit(2);
  }

  console.log(`\n${CYAN}${BOLD}Checking file:${RESET} ${absPath}`);
  const content = fs.readFileSync(absPath, 'utf8');
  const links = extractMarkdownLinks(content);

  if (links.length === 0) {
    console.log(`  ${YELLOW}No links found in file.${RESET}`);
    return { ok: 0, broken: 0, skipped: 0 };
  }

  const cache = new Set();
  return checkLinks(links, timeout, concurrency, cache, verbose, absPath);
}

// Check all markdown files in a directory
async function checkDirectory(dirPath, timeout, concurrency, verbose) {
  const absDir = path.resolve(dirPath);
  if (!fs.existsSync(absDir)) {
    console.error(`${RED}Directory not found:${RESET} ${absDir}`);
    process.exit(2);
  }

  const mdFiles = [];
  function walk(d) {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules') {
        walk(full);
      } else if (entry.isFile() && entry.name.endsWith('.md')) {
        mdFiles.push(full);
      }
    }
  }
  walk(absDir);

  if (mdFiles.length === 0) {
    console.log(`${YELLOW}No markdown files found in ${absDir}${RESET}`);
    return { ok: 0, broken: 0, skipped: 0 };
  }

  console.log(`${DIM}Found ${mdFiles.length} markdown file(s) in ${absDir}${RESET}`);

  const cache = new Set();
  let totalOk = 0, totalBroken = 0, totalSkipped = 0;

  for (const file of mdFiles) {
    console.log(`\n${CYAN}${BOLD}Checking:${RESET} ${file}`);
    const content = fs.readFileSync(file, 'utf8');
    const links = extractMarkdownLinks(content);
    if (links.length === 0) {
      console.log(`  ${DIM}No links found.${RESET}`);
      continue;
    }
    const { ok, broken, skipped } = await checkLinks(links, timeout, concurrency, cache, verbose, file);
    totalOk += ok;
    totalBroken += broken;
    totalSkipped += skipped;
  }

  return { ok: totalOk, broken: totalBroken, skipped: totalSkipped };
}

// Print summary
function printSummary(ok, broken, skipped) {
  console.log(`\n${'─'.repeat(50)}`);
  console.log(`${BOLD}Summary:${RESET}`);
  console.log(`  ${GREEN}OK:${RESET}      ${ok}`);
  console.log(`  ${RED}Broken:${RESET}  ${broken}`);
  console.log(`  ${YELLOW}Skipped:${RESET} ${skipped} ${DIM}(mailto:, tel:, #anchors, etc.)${RESET}`);
  console.log(`  ${BOLD}Total checked:${RESET} ${ok + broken}`);
  console.log('─'.repeat(50));

  if (broken > 0) {
    console.log(`\n${RED}${BOLD}FAILED${RESET} — ${broken} broken link(s) found.\n`);
    return 1;
  } else {
    console.log(`\n${GREEN}${BOLD}PASSED${RESET} — All links are OK.\n`);
    return 0;
  }
}

// Main
async function main() {
  const opts = parseArgs(process.argv);

  if (!opts.target && !opts.dir) {
    printHelp();
    process.exit(0);
  }

  console.log(`${BOLD}deadlink-checker-cli${RESET} v1.0.0`);
  console.log(`${DIM}timeout: ${opts.timeout}ms | concurrency: ${opts.concurrency}${RESET}\n`);

  let stats = { ok: 0, broken: 0, skipped: 0 };

  if (opts.dir) {
    stats = await checkDirectory(opts.dir, opts.timeout, opts.concurrency, opts.verbose);
  } else if (opts.target.startsWith('http://') || opts.target.startsWith('https://')) {
    stats = await crawlSite(opts.target, opts.depth, opts.timeout, opts.concurrency, opts.verbose);
  } else {
    // Treat as markdown file
    stats = await checkMarkdownFile(opts.target, opts.timeout, opts.concurrency, opts.verbose);
  }

  const exitCode = printSummary(stats.ok, stats.broken, stats.skipped);
  process.exit(exitCode);
}

main().catch(err => {
  console.error(`${RED}Unexpected error:${RESET}`, err.message);
  process.exit(2);
});
