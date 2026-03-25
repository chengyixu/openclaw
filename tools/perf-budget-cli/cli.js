#!/usr/bin/env node
'use strict';

const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

// ── ANSI colors ────────────────────────────────────────────────────────────
const c = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m',
  white: '\x1b[37m',
};

const noColor = process.env.NO_COLOR || process.env.CI_NO_COLOR;
const col = (color, str) => (noColor ? str : `${color}${str}${c.reset}`);

// ── Help ───────────────────────────────────────────────────────────────────
const HELP = `
${col(c.bold + c.cyan, 'perf-budget')} — Web Performance Budget Checker

${col(c.bold, 'USAGE')}
  perf-budget <url> [options]
  perf-budget --config <file.json> [options]

${col(c.bold, 'OPTIONS')}
  --ttfb   <ms>      Max time-to-first-byte in milliseconds   (default: 800)
  --total  <ms>      Max total response time in milliseconds  (default: 3000)
  --size   <kb>      Max response size in kilobytes           (default: 500)
  --config <file>    JSON config file with multiple URL budgets
  --json             Output results as JSON (for CI parsing)
  --no-color         Disable colored output
  --help, -h         Show this help

${col(c.bold, 'EXAMPLES')}
  perf-budget https://example.com
  perf-budget https://example.com --ttfb 500 --total 2000 --size 200
  perf-budget --config ./perf-budget.json
  perf-budget https://example.com --json

${col(c.bold, 'CONFIG FILE FORMAT')} (perf-budget.json)
  {
    "budgets": [
      {
        "url": "https://example.com",
        "ttfb": 600,
        "total": 2000,
        "size": 300
      },
      {
        "url": "https://example.com/api/health",
        "ttfb": 200,
        "total": 500,
        "size": 10
      }
    ]
  }
`;

// ── Argument parser ────────────────────────────────────────────────────────
function parseArgs(argv) {
  const args = { urls: [], ttfb: null, total: null, size: null, config: null, json: false };
  let i = 0;
  while (i < argv.length) {
    const a = argv[i];
    if (a === '--help' || a === '-h') { process.stdout.write(HELP + '\n'); process.exit(0); }
    else if (a === '--json') { args.json = true; }
    else if (a === '--no-color') { process.env.NO_COLOR = '1'; }
    else if (a === '--ttfb')  { args.ttfb  = parseInt(argv[++i], 10); }
    else if (a === '--total') { args.total = parseInt(argv[++i], 10); }
    else if (a === '--size')  { args.size  = parseInt(argv[++i], 10); }
    else if (a === '--config') { args.config = argv[++i]; }
    else if (!a.startsWith('--')) { args.urls.push(a); }
    i++;
  }
  return args;
}

// ── HTTP fetch with timing ─────────────────────────────────────────────────
function fetchWithTiming(rawUrl, redirectCount = 0) {
  return new Promise((resolve, reject) => {
    if (redirectCount > 5) return reject(new Error('Too many redirects'));

    let parsedUrl;
    try { parsedUrl = new URL(rawUrl); }
    catch (e) { return reject(new Error(`Invalid URL: ${rawUrl}`)); }

    const lib = parsedUrl.protocol === 'https:' ? https : http;
    const startTs = process.hrtime.bigint();
    let ttfbTs = null;
    let bytesReceived = 0;

    const options = {
      hostname: parsedUrl.hostname,
      port: parsedUrl.port || (parsedUrl.protocol === 'https:' ? 443 : 80),
      path: parsedUrl.pathname + parsedUrl.search,
      method: 'GET',
      headers: {
        'User-Agent': 'perf-budget-cli/1.0.0 (https://npmjs.com/package/perf-budget-cli)',
        'Accept': 'text/html,application/xhtml+xml,application/json,*/*',
        'Accept-Encoding': 'identity', // avoid gzip so we measure raw size
      },
      timeout: 15000,
    };

    const req = lib.request(options, (res) => {
      ttfbTs = process.hrtime.bigint();

      // Follow redirects
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.destroy();
        const redirectUrl = new URL(res.headers.location, rawUrl).href;
        return resolve(fetchWithTiming(redirectUrl, redirectCount + 1));
      }

      const contentLength = res.headers['content-length']
        ? parseInt(res.headers['content-length'], 10)
        : null;

      res.on('data', (chunk) => { bytesReceived += chunk.length; });
      res.on('end', () => {
        const endTs = process.hrtime.bigint();
        const nsToMs = (ns) => Number(ns) / 1e6;
        resolve({
          url: rawUrl,
          statusCode: res.statusCode,
          ttfb: nsToMs(ttfbTs - startTs),
          total: nsToMs(endTs - startTs),
          sizeBytes: contentLength !== null ? contentLength : bytesReceived,
          sizeKb: (contentLength !== null ? contentLength : bytesReceived) / 1024,
          contentType: res.headers['content-type'] || '',
        });
      });
      res.on('error', reject);
    });

    req.on('timeout', () => { req.destroy(); reject(new Error(`Request timed out for ${rawUrl}`)); });
    req.on('error', reject);
    req.end();
  });
}

// ── Budget check ───────────────────────────────────────────────────────────
function checkBudgets(result, budgets) {
  const checks = [];

  checks.push({
    metric: 'TTFB',
    value: Math.round(result.ttfb),
    limit: budgets.ttfb,
    unit: 'ms',
    pass: result.ttfb <= budgets.ttfb,
  });

  checks.push({
    metric: 'Total Time',
    value: Math.round(result.total),
    limit: budgets.total,
    unit: 'ms',
    pass: result.total <= budgets.total,
  });

  checks.push({
    metric: 'Page Size',
    value: Math.round(result.sizeKb * 10) / 10,
    limit: budgets.size,
    unit: 'KB',
    pass: result.sizeKb <= budgets.size,
  });

  return checks;
}

// ── Table renderer ─────────────────────────────────────────────────────────
function renderTable(url, statusCode, checks) {
  const width = 60;
  const line = col(c.gray, '─'.repeat(width));

  console.log('');
  console.log(col(c.bold + c.cyan, `  ${url}`));
  console.log(col(c.gray, `  HTTP ${statusCode}`));
  console.log(line);
  console.log(
    col(c.bold, `  ${'Metric'.padEnd(14)} ${'Value'.padEnd(12)} ${'Budget'.padEnd(12)} Status`)
  );
  console.log(line);

  let allPass = true;
  for (const chk of checks) {
    if (!chk.pass) allPass = false;
    const statusStr = chk.pass
      ? col(c.green, ' PASS')
      : col(c.red,   ' FAIL');
    const valueStr = `${chk.value}${chk.unit}`.padEnd(12);
    const limitStr = `${chk.limit}${chk.unit}`.padEnd(12);
    const valueColored = chk.pass
      ? col(c.green, valueStr)
      : col(c.red, valueStr);
    console.log(`  ${chk.metric.padEnd(14)} ${valueColored} ${col(c.gray, limitStr)} ${statusStr}`);
  }

  console.log(line);
  const summary = allPass
    ? col(c.green + c.bold, '  ALL BUDGETS PASSED')
    : col(c.red + c.bold,   '  BUDGET EXCEEDED');
  console.log(summary);
  console.log('');

  return allPass;
}

// ── Main ───────────────────────────────────────────────────────────────────
async function main() {
  const argv = process.argv.slice(2);
  const args = parseArgs(argv);

  // Build list of { url, ttfb, total, size }
  let targets = [];

  if (args.config) {
    const cfgPath = path.resolve(args.config);
    if (!fs.existsSync(cfgPath)) {
      console.error(col(c.red, `Config file not found: ${cfgPath}`));
      process.exit(2);
    }
    let cfg;
    try { cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')); }
    catch (e) { console.error(col(c.red, `Failed to parse config: ${e.message}`)); process.exit(2); }

    if (!cfg.budgets || !Array.isArray(cfg.budgets)) {
      console.error(col(c.red, 'Config must have a "budgets" array'));
      process.exit(2);
    }
    targets = cfg.budgets.map((b) => ({
      url: b.url,
      ttfb: b.ttfb ?? args.ttfb ?? 800,
      total: b.total ?? args.total ?? 3000,
      size: b.size ?? args.size ?? 500,
    }));
  } else if (args.urls.length > 0) {
    targets = args.urls.map((u) => ({
      url: u,
      ttfb: args.ttfb ?? 800,
      total: args.total ?? 3000,
      size: args.size ?? 500,
    }));
  } else {
    process.stdout.write(HELP + '\n');
    process.exit(0);
  }

  if (!args.json) {
    console.log(col(c.bold + c.cyan, '\nperf-budget-cli') + col(c.gray, ' — Web Performance Budget Checker'));
    console.log(col(c.gray, `Checking ${targets.length} URL(s)...\n`));
  }

  const allResults = [];
  let anyFail = false;

  for (const target of targets) {
    let result, error;
    try {
      result = await fetchWithTiming(target.url);
    } catch (e) {
      error = e.message;
    }

    if (error) {
      if (args.json) {
        allResults.push({ url: target.url, error, pass: false });
      } else {
        console.error(col(c.red, `  ERROR: ${target.url} — ${error}`));
      }
      anyFail = true;
      continue;
    }

    const checks = checkBudgets(result, { ttfb: target.ttfb, total: target.total, size: target.size });
    const pass = checks.every((c) => c.pass);
    if (!pass) anyFail = true;

    if (args.json) {
      allResults.push({
        url: result.url,
        statusCode: result.statusCode,
        ttfb: Math.round(result.ttfb),
        total: Math.round(result.total),
        sizeKb: Math.round(result.sizeKb * 10) / 10,
        budgets: { ttfb: target.ttfb, total: target.total, size: target.size },
        checks: checks.map((ch) => ({ metric: ch.metric, value: ch.value, limit: ch.limit, unit: ch.unit, pass: ch.pass })),
        pass,
      });
    } else {
      renderTable(result.url, result.statusCode, checks);
    }
  }

  if (args.json) {
    console.log(JSON.stringify({ pass: !anyFail, results: allResults }, null, 2));
  } else {
    if (targets.length > 1) {
      const passCount = allResults.filter((r) => r.pass).length;
      console.log(col(c.bold, `Summary: ${targets.length} URLs checked`));
      if (!anyFail) {
        console.log(col(c.green + c.bold, 'All URLs passed their budgets.\n'));
      } else {
        const failCount = targets.length - allResults.filter((r) => r.pass !== false).length + allResults.filter((r) => r.pass === false).length;
        console.log(col(c.red + c.bold, `Some URLs exceeded their budgets.\n`));
      }
    }
  }

  process.exit(anyFail ? 1 : 0);
}

main().catch((e) => {
  console.error(col(c.red, `Fatal: ${e.message}`));
  process.exit(2);
});
