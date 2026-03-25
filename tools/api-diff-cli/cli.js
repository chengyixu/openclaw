#!/usr/bin/env node
'use strict';

const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

// ─── ANSI Colors ────────────────────────────────────────────────────────────
const C = {
  reset:  '\x1b[0m',
  bold:   '\x1b[1m',
  red:    '\x1b[31m',
  green:  '\x1b[32m',
  yellow: '\x1b[33m',
  cyan:   '\x1b[36m',
  gray:   '\x1b[90m',
  white:  '\x1b[37m',
};

function c(color, text) {
  if (process.env.NO_COLOR || !process.stdout.isTTY) return text;
  return color + text + C.reset;
}

// ─── HTTP Fetch (no deps) ────────────────────────────────────────────────────
function fetchUrl(rawUrl, method, body, headers) {
  return new Promise((resolve, reject) => {
    const parsed = new url.URL(rawUrl);
    const mod = parsed.protocol === 'https:' ? https : http;
    const reqHeaders = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'User-Agent': 'api-diff-cli/1.0.0',
      ...headers,
    };
    if (body) reqHeaders['Content-Length'] = Buffer.byteLength(body);

    const options = {
      hostname: parsed.hostname,
      port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
      path: parsed.pathname + (parsed.search || ''),
      method: method || 'GET',
      headers: reqHeaders,
    };

    const req = mod.request(options, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          resolve({ status: res.statusCode, headers: res.headers, body: json, raw: data });
        } catch {
          resolve({ status: res.statusCode, headers: res.headers, body: null, raw: data });
        }
      });
    });

    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

// ─── Deep Diff Engine ────────────────────────────────────────────────────────
function typeOf(val) {
  if (val === null) return 'null';
  if (Array.isArray(val)) return 'array';
  return typeof val;
}

function formatVal(val) {
  if (val === null) return 'null';
  if (val === undefined) return 'undefined';
  if (typeof val === 'string') return `"${val.length > 60 ? val.slice(0, 57) + '...' : val}"`;
  if (typeof val === 'object') return '[object]';
  return String(val);
}

function deepDiff(a, b, path, ignoreKeys, diffs) {
  if (diffs === undefined) diffs = [];
  const pathStr = path || '(root)';

  const ta = typeOf(a);
  const tb = typeOf(b);

  // Type mismatch
  if (ta !== tb) {
    diffs.push({ type: 'changed', path: pathStr, from: a, to: b });
    return diffs;
  }

  // Primitive comparison
  if (ta !== 'object' && ta !== 'array') {
    if (a !== b) {
      diffs.push({ type: 'changed', path: pathStr, from: a, to: b });
    }
    return diffs;
  }

  // Array comparison
  if (ta === 'array') {
    const maxLen = Math.max(a.length, b.length);
    for (let i = 0; i < maxLen; i++) {
      const childPath = `${pathStr}[${i}]`;
      if (i >= a.length) {
        diffs.push({ type: 'added', path: childPath, to: b[i] });
      } else if (i >= b.length) {
        diffs.push({ type: 'removed', path: childPath, from: a[i] });
      } else {
        deepDiff(a[i], b[i], childPath, ignoreKeys, diffs);
      }
    }
    return diffs;
  }

  // Object comparison
  const keysA = Object.keys(a || {});
  const keysB = Object.keys(b || {});
  const allKeys = new Set([...keysA, ...keysB]);

  for (const key of allKeys) {
    if (ignoreKeys && ignoreKeys.includes(key)) continue;
    const childPath = path ? `${path}.${key}` : key;

    if (!(key in a)) {
      diffs.push({ type: 'added', path: childPath, to: b[key] });
    } else if (!(key in b)) {
      diffs.push({ type: 'removed', path: childPath, from: a[key] });
    } else {
      deepDiff(a[key], b[key], childPath, ignoreKeys, diffs);
    }
  }

  return diffs;
}

// ─── Output Diff ─────────────────────────────────────────────────────────────
function printDiff(diffs, label1, label2) {
  if (diffs.length === 0) {
    console.log(c(C.green, '\n  No differences found. Responses are identical.\n'));
    return;
  }

  let added = 0, removed = 0, changed = 0;

  console.log('');
  for (const d of diffs) {
    if (d.type === 'added') {
      added++;
      console.log(c(C.green,   `  + ${d.path}: ${formatVal(d.to)}`));
    } else if (d.type === 'removed') {
      removed++;
      console.log(c(C.red,     `  - ${d.path}: ${formatVal(d.from)}`));
    } else {
      changed++;
      console.log(c(C.yellow,  `  ~ ${d.path}:`));
      console.log(c(C.red,     `      ${label1}: ${formatVal(d.from)}`));
      console.log(c(C.green,   `      ${label2}: ${formatVal(d.to)}`));
    }
  }

  console.log('');
  const summary = [];
  if (added)   summary.push(c(C.green,  `${added} added`));
  if (removed) summary.push(c(C.red,    `${removed} removed`));
  if (changed) summary.push(c(C.yellow, `${changed} changed`));
  console.log(c(C.bold, '  Summary: ') + summary.join(', '));
  console.log('');
}

function printStatusHeader(label, res) {
  const statusColor = res.status < 300 ? C.green : res.status < 400 ? C.yellow : C.red;
  console.log(c(C.cyan, `  ${label}`) + c(C.gray, ' → ') + c(statusColor, `HTTP ${res.status}`));
}

// ─── Usage ───────────────────────────────────────────────────────────────────
function printUsage() {
  console.log(`
${c(C.bold, 'api-diff-cli')} — Compare API responses and detect regressions

${c(C.bold, 'USAGE')}
  api-diff <url1> <url2>
  api-diff --baseline <file.json> <url>
  api-diff --save <file.json> <url>

${c(C.bold, 'OPTIONS')}
  --method  <METHOD>       HTTP method (default: GET)
  --body    <JSON>         Request body for POST/PUT
  --header  <K:V>          Add request header (repeatable)
  --ignore-keys <k1,k2>    Comma-separated keys to ignore in diff
  --baseline <file>        Compare live URL against saved JSON baseline
  --save <file>            Save API response as baseline JSON file
  --no-color               Disable colored output
  --help                   Show this help

${c(C.bold, 'EXAMPLES')}
  # Compare two API versions
  api-diff https://api.example.com/v1/users https://api.example.com/v2/users

  # Ignore volatile fields
  api-diff --ignore-keys "updatedAt,timestamp,requestId" \\
    https://old.api/data https://new.api/data

  # POST request comparison
  api-diff --method POST --body '{"id":1}' \\
    https://old.api/search https://new.api/search

  # Save a baseline
  api-diff --save baseline.json https://api.example.com/users

  # Compare against baseline
  api-diff --baseline baseline.json https://api.example.com/users

  # Custom headers
  api-diff --header "Authorization:Bearer token123" \\
    https://api.example.com/v1/me https://api.example.com/v2/me

${c(C.bold, 'CI INTEGRATION')}
  # Exit code 1 if differences found — use in pipelines:
  api-diff https://staging.api/users https://prod.api/users || exit 1

  # GitHub Actions example:
  #   - name: API Regression Check
  #     run: npx api-diff-cli https://\$STAGING_URL/health https://\$PROD_URL/health

${c(C.bold, 'EXIT CODES')}
  0  — No differences (or baseline saved successfully)
  1  — Differences found
  2  — Error (network failure, invalid JSON, etc.)
`);
}

// ─── Argument Parser ─────────────────────────────────────────────────────────
function parseArgs(argv) {
  const args = argv.slice(2);
  const opts = {
    method: 'GET',
    body: null,
    headers: {},
    ignoreKeys: [],
    baseline: null,
    save: null,
    urls: [],
  };

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--help' || a === '-h') { printUsage(); process.exit(0); }
    else if (a === '--no-color') { process.env.NO_COLOR = '1'; }
    else if (a === '--method' || a === '-X') { opts.method = args[++i].toUpperCase(); }
    else if (a === '--body' || a === '-d')   { opts.body = args[++i]; }
    else if (a === '--header' || a === '-H') {
      const [k, ...vParts] = args[++i].split(':');
      opts.headers[k.trim()] = vParts.join(':').trim();
    }
    else if (a === '--ignore-keys') {
      opts.ignoreKeys = args[++i].split(',').map(s => s.trim());
    }
    else if (a === '--baseline') { opts.baseline = args[++i]; }
    else if (a === '--save')     { opts.save = args[++i]; }
    else if (a.startsWith('http://') || a.startsWith('https://')) {
      opts.urls.push(a);
    } else {
      console.error(c(C.red, `  Unknown argument: ${a}`));
      process.exit(2);
    }
  }
  return opts;
}

// ─── Main ────────────────────────────────────────────────────────────────────
async function main() {
  const opts = parseArgs(process.argv);

  console.log(c(C.bold, '\n  api-diff-cli') + c(C.gray, ' v1.0.0\n'));

  // ── SAVE mode ──────────────────────────────────────────────────────────────
  if (opts.save) {
    if (opts.urls.length < 1) {
      console.error(c(C.red, '  Error: --save requires a URL.\n'));
      process.exit(2);
    }
    const target = opts.urls[0];
    console.log(c(C.cyan, `  Fetching: `) + target);
    try {
      const res = await fetchUrl(target, opts.method, opts.body, opts.headers);
      printStatusHeader(target, res);
      if (res.body === null) {
        console.error(c(C.red, '  Error: Response is not valid JSON.'));
        process.exit(2);
      }
      const outPath = path.resolve(opts.save);
      fs.writeFileSync(outPath, JSON.stringify(res.body, null, 2));
      console.log(c(C.green, `\n  Baseline saved to: ${outPath}\n`));
      process.exit(0);
    } catch (err) {
      console.error(c(C.red, `  Network error: ${err.message}`));
      process.exit(2);
    }
  }

  // ── BASELINE mode ──────────────────────────────────────────────────────────
  if (opts.baseline) {
    if (opts.urls.length < 1) {
      console.error(c(C.red, '  Error: --baseline requires a URL.\n'));
      process.exit(2);
    }
    const bPath = path.resolve(opts.baseline);
    if (!fs.existsSync(bPath)) {
      console.error(c(C.red, `  Error: Baseline file not found: ${bPath}`));
      process.exit(2);
    }
    let baselineData;
    try {
      baselineData = JSON.parse(fs.readFileSync(bPath, 'utf8'));
    } catch {
      console.error(c(C.red, `  Error: Baseline file is not valid JSON.`));
      process.exit(2);
    }

    const liveUrl = opts.urls[0];
    console.log(c(C.cyan, `  Baseline: `) + bPath);
    console.log(c(C.cyan, `  Live:     `) + liveUrl);

    let liveRes;
    try {
      liveRes = await fetchUrl(liveUrl, opts.method, opts.body, opts.headers);
    } catch (err) {
      console.error(c(C.red, `  Network error: ${err.message}`));
      process.exit(2);
    }

    printStatusHeader(liveUrl, liveRes);

    if (liveRes.body === null) {
      console.error(c(C.red, '  Error: Live response is not valid JSON.'));
      process.exit(2);
    }

    const diffs = deepDiff(baselineData, liveRes.body, '', opts.ignoreKeys);
    printDiff(diffs, 'baseline', 'live');

    process.exit(diffs.length > 0 ? 1 : 0);
  }

  // ── TWO-URL mode ───────────────────────────────────────────────────────────
  if (opts.urls.length < 2) {
    console.error(c(C.red, '  Error: Provide two URLs to compare, or use --baseline / --save.\n'));
    printUsage();
    process.exit(2);
  }

  const [url1, url2] = opts.urls;
  console.log(c(C.cyan, `  URL 1: `) + url1);
  console.log(c(C.cyan, `  URL 2: `) + url2);
  if (opts.ignoreKeys.length) {
    console.log(c(C.gray, `  Ignoring keys: ${opts.ignoreKeys.join(', ')}`));
  }
  console.log('');

  let res1, res2;
  try {
    [res1, res2] = await Promise.all([
      fetchUrl(url1, opts.method, opts.body, opts.headers),
      fetchUrl(url2, opts.method, opts.body, opts.headers),
    ]);
  } catch (err) {
    console.error(c(C.red, `  Network error: ${err.message}`));
    process.exit(2);
  }

  printStatusHeader('URL 1', res1);
  printStatusHeader('URL 2', res2);

  if (res1.body === null || res2.body === null) {
    console.error(c(C.red, '\n  Error: One or both responses are not valid JSON.'));
    if (res1.body === null) console.error(c(C.gray, `  URL 1 raw (first 200): ${res1.raw.slice(0, 200)}`));
    if (res2.body === null) console.error(c(C.gray, `  URL 2 raw (first 200): ${res2.raw.slice(0, 200)}`));
    process.exit(2);
  }

  const diffs = deepDiff(res1.body, res2.body, '', opts.ignoreKeys);
  printDiff(diffs, 'URL 1', 'URL 2');

  process.exit(diffs.length > 0 ? 1 : 0);
}

main().catch(err => {
  console.error(c(C.red, `\n  Fatal error: ${err.message}\n`));
  process.exit(2);
});
