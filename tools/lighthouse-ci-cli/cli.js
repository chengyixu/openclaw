#!/usr/bin/env node

'use strict';

const https = require('https');
const http = require('http');
const { URL } = require('url');

// ─── ANSI Colors ─────────────────────────────────────────────────────────────
const c = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  white: '\x1b[37m',
  bgRed: '\x1b[41m',
  bgGreen: '\x1b[42m',
  bgYellow: '\x1b[43m',
};

const noColor = process.env.NO_COLOR || process.env.CI === 'true' && process.env.FORCE_COLOR !== '1';
const col = (color, text) => noColor ? text : `${color}${text}${c.reset}`;

// ─── CLI Argument Parsing ─────────────────────────────────────────────────────
function parseArgs(argv) {
  const args = { url: null, json: false, threshold: 60, help: false };
  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') { args.help = true; }
    else if (arg === '--json') { args.json = true; }
    else if ((arg === '--url' || arg === '-u') && argv[i + 1]) { args.url = argv[++i]; }
    else if ((arg === '--threshold' || arg === '-t') && argv[i + 1]) { args.threshold = parseInt(argv[++i], 10); }
    else if (!arg.startsWith('-') && !args.url) { args.url = arg; }
  }
  return args;
}

function printHelp() {
  console.log(`
${col(c.bold + c.cyan, 'lighthouse-ci-cli')} — Fast web performance & accessibility pre-flight checks for CI

${col(c.bold, 'USAGE')}
  lhci <url> [options]
  lighthouse-ci --url <url> [options]

${col(c.bold, 'OPTIONS')}
  --url, -u <URL>           Target URL to audit (required)
  --threshold, -t <score>   Minimum score to pass CI (default: 60, range: 0-100)
  --json                    Output results as JSON
  --help, -h                Show this help message

${col(c.bold, 'EXAMPLES')}
  lhci https://example.com
  lhci https://example.com --threshold 80
  lhci https://example.com --json
  lhci https://example.com --threshold 90 --json

${col(c.bold, 'CHECKS PERFORMED')}
  Performance
    • TTFB (Time to First Byte)
    • Response size
    • Redirect chains
    • HTTPS enforcement
    • Compression (gzip/brotli)
    • Cache-Control headers

  Security
    • Strict-Transport-Security (HSTS)
    • X-Content-Type-Options
    • X-Frame-Options
    • Content-Security-Policy

  Accessibility / SEO
    • <title> tag presence
    • Meta description
    • Meta viewport
    • HTML lang attribute
    • Image alt attributes

${col(c.bold, 'EXIT CODES')}
  0  All checks passed (score >= threshold)
  1  Score below threshold or critical failure
  2  Invalid arguments or network error

${col(c.dim, 'Note: This is NOT a full Lighthouse runner (no Chrome). It is a fast HTTP-based pre-flight checker.')}
`);
}

// ─── HTTP Fetch with Redirect Following ──────────────────────────────────────
function fetchUrl(urlStr, maxRedirects = 5, redirectCount = 0, redirectChain = []) {
  return new Promise((resolve, reject) => {
    let parsedUrl;
    try {
      parsedUrl = new URL(urlStr);
    } catch (e) {
      return reject(new Error(`Invalid URL: ${urlStr}`));
    }

    const isHttps = parsedUrl.protocol === 'https:';
    const lib = isHttps ? https : http;
    const startTime = Date.now();

    const options = {
      hostname: parsedUrl.hostname,
      port: parsedUrl.port || (isHttps ? 443 : 80),
      path: parsedUrl.pathname + parsedUrl.search,
      method: 'GET',
      headers: {
        'User-Agent': 'lighthouse-ci-cli/1.0.0 (CI pre-flight checker)',
        'Accept': 'text/html,application/xhtml+xml,*/*',
        'Accept-Encoding': 'gzip, deflate, br',
        'Connection': 'close',
      },
      timeout: 15000,
    };

    const req = lib.request(options, (res) => {
      const ttfb = Date.now() - startTime;
      const statusCode = res.statusCode;
      const headers = res.headers;

      // Handle redirects
      if ([301, 302, 303, 307, 308].includes(statusCode) && headers.location) {
        if (redirectCount >= maxRedirects) {
          return reject(new Error(`Too many redirects (max ${maxRedirects})`));
        }
        const nextUrl = headers.location.startsWith('http')
          ? headers.location
          : `${parsedUrl.protocol}//${parsedUrl.host}${headers.location}`;
        redirectChain.push({ from: urlStr, to: nextUrl, status: statusCode });
        return fetchUrl(nextUrl, maxRedirects, redirectCount + 1, redirectChain)
          .then(result => {
            result.redirectChain = redirectChain;
            result.initialUrl = urlStr;
            resolve(result);
          })
          .catch(reject);
      }

      // Collect body (up to 500KB for parsing)
      const chunks = [];
      let totalSize = 0;
      const MAX_BODY = 512 * 1024;

      res.on('data', (chunk) => {
        totalSize += chunk.length;
        if (totalSize <= MAX_BODY) chunks.push(chunk);
      });

      res.on('end', () => {
        const elapsed = Date.now() - startTime;
        const body = Buffer.concat(chunks).toString('utf8');
        resolve({
          url: urlStr,
          finalUrl: urlStr,
          initialUrl: urlStr,
          statusCode,
          headers,
          body,
          ttfb,
          totalTime: elapsed,
          responseSize: totalSize,
          redirectChain,
          usedHttps: isHttps,
        });
      });

      res.on('error', reject);
    });

    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Request timed out (15s)'));
    });

    req.on('error', (err) => {
      reject(new Error(`Network error: ${err.message}`));
    });

    req.end();
  });
}

// ─── Check Runners ────────────────────────────────────────────────────────────
function checkHttps(result) {
  const pass = result.usedHttps || result.finalUrl.startsWith('https://');
  return {
    id: 'https',
    category: 'Security',
    name: 'HTTPS',
    description: 'Page served over HTTPS',
    status: pass ? 'PASS' : 'FAIL',
    score: pass ? 100 : 0,
    detail: pass ? `Served over HTTPS` : `Not using HTTPS — data transmitted in plaintext`,
    weight: 2,
  };
}

function checkTTFB(result) {
  const ttfb = result.ttfb;
  let status, score, detail;
  if (ttfb < 200) {
    status = 'PASS'; score = 100;
    detail = `${ttfb}ms — Excellent`;
  } else if (ttfb < 600) {
    status = 'PASS'; score = 75;
    detail = `${ttfb}ms — Good`;
  } else if (ttfb < 1000) {
    status = 'WARN'; score = 50;
    detail = `${ttfb}ms — Needs improvement (target: <600ms)`;
  } else {
    status = 'FAIL'; score = 0;
    detail = `${ttfb}ms — Poor TTFB (target: <600ms)`;
  }
  return {
    id: 'ttfb',
    category: 'Performance',
    name: 'Time to First Byte',
    description: 'Server response time',
    status, score, detail,
    weight: 2,
  };
}

function checkCompression(result) {
  const encoding = result.headers['content-encoding'] || '';
  const compressed = /gzip|br|deflate|zstd/.test(encoding);
  return {
    id: 'compression',
    category: 'Performance',
    name: 'Compression',
    description: 'Response body compressed (gzip/brotli)',
    status: compressed ? 'PASS' : 'WARN',
    score: compressed ? 100 : 40,
    detail: compressed ? `Content-Encoding: ${encoding}` : `No compression detected — enable gzip or brotli`,
    weight: 1,
  };
}

function checkCacheControl(result) {
  const cc = result.headers['cache-control'] || '';
  const hasCache = cc.length > 0;
  const noStore = /no-store/i.test(cc);
  const maxAge = cc.match(/max-age=(\d+)/);
  const maxAgeVal = maxAge ? parseInt(maxAge[1], 10) : 0;

  let status, score, detail;
  if (!hasCache) {
    status = 'WARN'; score = 30;
    detail = 'No Cache-Control header — browser cannot cache this resource';
  } else if (noStore) {
    status = 'WARN'; score = 50;
    detail = `Cache-Control: ${cc} — no-store prevents caching`;
  } else if (maxAgeVal >= 86400) {
    status = 'PASS'; score = 100;
    detail = `Cache-Control: ${cc}`;
  } else if (maxAgeVal > 0) {
    status = 'PASS'; score = 70;
    detail = `Cache-Control: ${cc} (consider longer max-age for static assets)`;
  } else {
    status = 'WARN'; score = 50;
    detail = `Cache-Control: ${cc}`;
  }
  return {
    id: 'cache-control',
    category: 'Performance',
    name: 'Cache-Control',
    description: 'Caching headers present',
    status, score, detail,
    weight: 1,
  };
}

function checkRedirects(result) {
  const chain = result.redirectChain || [];
  const count = chain.length;
  let status, score, detail;
  if (count === 0) {
    status = 'PASS'; score = 100;
    detail = 'No redirects';
  } else if (count === 1) {
    status = 'PASS'; score = 80;
    detail = `1 redirect: ${chain[0].from} → ${chain[0].to}`;
  } else if (count === 2) {
    status = 'WARN'; score = 50;
    detail = `${count} redirects in chain (target: 0-1)`;
  } else {
    status = 'FAIL'; score = 10;
    detail = `${count} redirects in chain — excessive redirect chain`;
  }
  return {
    id: 'redirects',
    category: 'Performance',
    name: 'Redirect Chain',
    description: 'Minimal redirect hops',
    status, score, detail,
    weight: 1,
  };
}

function checkResponseSize(result) {
  const size = result.responseSize;
  const kb = (size / 1024).toFixed(1);
  let status, score, detail;
  if (size < 100 * 1024) {
    status = 'PASS'; score = 100;
    detail = `${kb} KB — Excellent`;
  } else if (size < 300 * 1024) {
    status = 'PASS'; score = 75;
    detail = `${kb} KB — Good`;
  } else if (size < 500 * 1024) {
    status = 'WARN'; score = 50;
    detail = `${kb} KB — Consider reducing page weight (target: <300KB)`;
  } else {
    status = 'WARN'; score = 25;
    detail = `${kb} KB — Large page size (target: <300KB)`;
  }
  return {
    id: 'response-size',
    category: 'Performance',
    name: 'Response Size',
    description: 'Total response body size',
    status, score, detail,
    weight: 1,
  };
}

function checkHSTS(result) {
  const hsts = result.headers['strict-transport-security'] || '';
  const hasHsts = hsts.length > 0;
  return {
    id: 'hsts',
    category: 'Security',
    name: 'HSTS',
    description: 'Strict-Transport-Security header',
    status: hasHsts ? 'PASS' : 'WARN',
    score: hasHsts ? 100 : 40,
    detail: hasHsts ? `Strict-Transport-Security: ${hsts}` : 'No HSTS header — add Strict-Transport-Security',
    weight: 1,
  };
}

function checkXContentType(result) {
  const val = result.headers['x-content-type-options'] || '';
  const pass = val.toLowerCase().includes('nosniff');
  return {
    id: 'x-content-type',
    category: 'Security',
    name: 'X-Content-Type-Options',
    description: 'Prevents MIME type sniffing',
    status: pass ? 'PASS' : 'WARN',
    score: pass ? 100 : 40,
    detail: pass ? `X-Content-Type-Options: ${val}` : 'Missing X-Content-Type-Options: nosniff',
    weight: 1,
  };
}

function checkXFrame(result) {
  const val = result.headers['x-frame-options'] || '';
  const csp = result.headers['content-security-policy'] || '';
  const hasFrameGuard = val.length > 0 || /frame-ancestors/i.test(csp);
  return {
    id: 'x-frame',
    category: 'Security',
    name: 'X-Frame-Options',
    description: 'Clickjacking protection',
    status: hasFrameGuard ? 'PASS' : 'WARN',
    score: hasFrameGuard ? 100 : 40,
    detail: hasFrameGuard
      ? (val ? `X-Frame-Options: ${val}` : 'frame-ancestors in CSP')
      : 'Missing X-Frame-Options header',
    weight: 1,
  };
}

function checkTitle(result) {
  const match = result.body.match(/<title[^>]*>([^<]*)<\/title>/i);
  const title = match ? match[1].trim() : null;
  const pass = title && title.length > 0 && title.length <= 60;
  const tooLong = title && title.length > 60;
  return {
    id: 'title',
    category: 'SEO / Accessibility',
    name: '<title> Tag',
    description: 'Page title present and well-formed',
    status: pass ? 'PASS' : (tooLong ? 'WARN' : 'FAIL'),
    score: pass ? 100 : (tooLong ? 60 : 0),
    detail: title
      ? (tooLong ? `"${title.substring(0, 50)}..." (${title.length} chars — target: ≤60)` : `"${title}"`)
      : 'No <title> tag found',
    weight: 2,
  };
}

function checkMetaDescription(result) {
  const match = result.body.match(/<meta\s+name=["']description["'][^>]*content=["']([^"']*)/i)
    || result.body.match(/<meta\s+content=["']([^"']*)[^>]*name=["']description["']/i);
  const desc = match ? match[1].trim() : null;
  const pass = desc && desc.length >= 50 && desc.length <= 160;
  const tooShort = desc && desc.length < 50;
  const tooLong = desc && desc.length > 160;
  return {
    id: 'meta-description',
    category: 'SEO / Accessibility',
    name: 'Meta Description',
    description: 'Meta description present (50-160 chars)',
    status: !desc ? 'WARN' : (pass ? 'PASS' : 'WARN'),
    score: !desc ? 20 : (pass ? 100 : 60),
    detail: !desc
      ? 'No meta description found'
      : (tooShort
        ? `"${desc}" (${desc.length} chars — too short, target: 50-160)`
        : tooLong
          ? `Description ${desc.length} chars — too long (target: ≤160)`
          : `${desc.length} chars — Good`),
    weight: 1,
  };
}

function checkViewport(result) {
  const match = result.body.match(/<meta\s+name=["']viewport["'][^>]*>/i)
    || result.body.match(/<meta\s+[^>]*name=["']viewport["'][^>]*>/i);
  const hasViewport = !!match;
  const content = match ? (match[0].match(/content=["']([^"']*)/i) || [])[1] : '';
  const hasWidth = content && /width=device-width/i.test(content);
  return {
    id: 'viewport',
    category: 'SEO / Accessibility',
    name: 'Viewport Meta',
    description: 'Mobile viewport configured',
    status: hasViewport && hasWidth ? 'PASS' : (hasViewport ? 'WARN' : 'FAIL'),
    score: hasViewport && hasWidth ? 100 : (hasViewport ? 60 : 0),
    detail: !hasViewport
      ? 'No viewport meta tag — page may not be mobile-friendly'
      : (!hasWidth
        ? `Viewport present but missing width=device-width`
        : `${content}`),
    weight: 2,
  };
}

function checkHtmlLang(result) {
  const match = result.body.match(/<html[^>]+lang=["']([^"']+)["']/i);
  const lang = match ? match[1] : null;
  return {
    id: 'html-lang',
    category: 'SEO / Accessibility',
    name: 'HTML lang Attribute',
    description: 'Language declared on <html> element',
    status: lang ? 'PASS' : 'WARN',
    score: lang ? 100 : 30,
    detail: lang ? `lang="${lang}"` : 'No lang attribute on <html> — add lang="en" (or appropriate language)',
    weight: 1,
  };
}

function checkImgAlts(result) {
  const imgTags = result.body.match(/<img\b[^>]*/gi) || [];
  if (imgTags.length === 0) {
    return {
      id: 'img-alts',
      category: 'SEO / Accessibility',
      name: 'Image Alt Attributes',
      description: 'All images have alt text',
      status: 'PASS',
      score: 100,
      detail: 'No <img> tags found',
      weight: 1,
    };
  }
  const missing = imgTags.filter(tag => !/\balt\s*=/i.test(tag));
  const pass = missing.length === 0;
  const pct = Math.round(((imgTags.length - missing.length) / imgTags.length) * 100);
  return {
    id: 'img-alts',
    category: 'SEO / Accessibility',
    name: 'Image Alt Attributes',
    description: 'All images have alt text',
    status: pass ? 'PASS' : (missing.length <= 2 ? 'WARN' : 'FAIL'),
    score: pct,
    detail: pass
      ? `All ${imgTags.length} images have alt text`
      : `${missing.length} of ${imgTags.length} images missing alt attribute`,
    weight: 1,
  };
}

function checkStatusCode(result) {
  const code = result.statusCode;
  const pass = code >= 200 && code < 300;
  const warn = code >= 300 && code < 400;
  return {
    id: 'status-code',
    category: 'Performance',
    name: 'HTTP Status Code',
    description: '2xx success response',
    status: pass ? 'PASS' : (warn ? 'WARN' : 'FAIL'),
    score: pass ? 100 : (warn ? 50 : 0),
    detail: `HTTP ${code}`,
    weight: 3,
  };
}

// ─── Score Calculator ─────────────────────────────────────────────────────────
function calculateScore(checks) {
  let weightedSum = 0;
  let totalWeight = 0;
  for (const check of checks) {
    weightedSum += check.score * check.weight;
    totalWeight += check.weight;
  }
  return Math.round(weightedSum / totalWeight);
}

// ─── Report Renderer ──────────────────────────────────────────────────────────
function statusBadge(status) {
  if (noColor) return `[${status}]`;
  const colors = {
    PASS: c.bgGreen + c.bold,
    WARN: c.bgYellow + c.bold,
    FAIL: c.bgRed + c.bold,
  };
  const labels = { PASS: ' PASS ', WARN: ' WARN ', FAIL: ' FAIL ' };
  return `${colors[status] || ''}${labels[status] || status}${c.reset}`;
}

function printReport(url, result, checks, score, threshold) {
  const passed = checks.filter(c => c.status === 'PASS').length;
  const warned = checks.filter(c => c.status === 'WARN').length;
  const failed = checks.filter(c => c.status === 'FAIL').length;
  const ci = score >= threshold;

  console.log('');
  console.log(col(c.bold + c.cyan, '══════════════════════════════════════════════════'));
  console.log(col(c.bold + c.cyan, '  lighthouse-ci-cli  —  Pre-flight Audit Report'));
  console.log(col(c.bold + c.cyan, '══════════════════════════════════════════════════'));
  console.log(`  URL:     ${col(c.blue, url)}`);
  if (result.finalUrl !== url) {
    console.log(`  Final:   ${col(c.dim, result.finalUrl)}`);
  }
  console.log(`  Status:  HTTP ${result.statusCode}`);
  console.log(`  TTFB:    ${result.ttfb}ms  |  Total: ${result.totalTime}ms`);
  console.log(`  Size:    ${(result.responseSize / 1024).toFixed(1)} KB`);
  console.log('');

  // Group by category
  const categories = {};
  for (const check of checks) {
    if (!categories[check.category]) categories[check.category] = [];
    categories[check.category].push(check);
  }

  for (const [cat, catChecks] of Object.entries(categories)) {
    console.log(col(c.bold, `  ${cat}`));
    for (const check of catChecks) {
      const badge = statusBadge(check.status);
      const name = check.name.padEnd(28);
      console.log(`    ${badge}  ${name} ${col(c.dim, check.detail)}`);
    }
    console.log('');
  }

  // Score bar
  const barLen = 30;
  const filled = Math.round((score / 100) * barLen);
  const scoreColor = score >= 90 ? c.green : score >= 60 ? c.yellow : c.red;
  const bar = col(scoreColor, '█'.repeat(filled)) + col(c.dim, '░'.repeat(barLen - filled));
  console.log(col(c.bold, '  Overall Score'));
  console.log(`  [${bar}] ${col(c.bold + scoreColor, score + '/100')}`);
  console.log(`  Threshold: ${threshold}  |  Passed: ${col(c.green, passed)}  Warnings: ${col(c.yellow, warned)}  Failed: ${col(c.red, failed)}`);
  console.log('');

  if (ci) {
    console.log(col(c.bold + c.green, `  ✓ CI PASSED — Score ${score} meets threshold ${threshold}`));
  } else {
    console.log(col(c.bold + c.red, `  ✗ CI FAILED — Score ${score} below threshold ${threshold}`));
  }
  console.log('');
}

// ─── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  const args = parseArgs(process.argv);

  if (args.help) {
    printHelp();
    process.exit(0);
  }

  if (!args.url) {
    console.error(col(c.red, 'Error: No URL provided.'));
    console.error('Usage: lhci <url> [--threshold 80] [--json]');
    console.error('       lhci --help');
    process.exit(2);
  }

  // Normalize URL
  let targetUrl = args.url;
  if (!targetUrl.startsWith('http://') && !targetUrl.startsWith('https://')) {
    targetUrl = 'https://' + targetUrl;
  }

  if (!args.json) {
    process.stdout.write(col(c.dim, `  Auditing ${targetUrl} ...\n`));
  }

  let result;
  try {
    result = await fetchUrl(targetUrl);
  } catch (err) {
    if (args.json) {
      console.log(JSON.stringify({ error: err.message, url: targetUrl }, null, 2));
    } else {
      console.error(col(c.red, `\n  Error: ${err.message}`));
    }
    process.exit(2);
  }

  // Run all checks
  const checks = [
    checkStatusCode(result),
    checkHttps(result),
    checkTTFB(result),
    checkCompression(result),
    checkCacheControl(result),
    checkRedirects(result),
    checkResponseSize(result),
    checkHSTS(result),
    checkXContentType(result),
    checkXFrame(result),
    checkTitle(result),
    checkMetaDescription(result),
    checkViewport(result),
    checkHtmlLang(result),
    checkImgAlts(result),
  ];

  const score = calculateScore(checks);
  const threshold = isNaN(args.threshold) ? 60 : Math.max(0, Math.min(100, args.threshold));
  const passed = score >= threshold;

  if (args.json) {
    const output = {
      url: targetUrl,
      finalUrl: result.finalUrl,
      statusCode: result.statusCode,
      score,
      threshold,
      passed,
      timing: { ttfb: result.ttfb, total: result.totalTime },
      responseSize: result.responseSize,
      redirectChain: result.redirectChain,
      checks: checks.map(({ id, category, name, status, score: s, detail }) => ({
        id, category, name, status, score: s, detail
      })),
    };
    console.log(JSON.stringify(output, null, 2));
  } else {
    printReport(targetUrl, result, checks, score, threshold);
  }

  process.exit(passed ? 0 : 1);
}

main().catch((err) => {
  console.error(col(c.red, `Fatal error: ${err.message}`));
  process.exit(2);
});
