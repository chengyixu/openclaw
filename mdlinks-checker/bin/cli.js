#!/usr/bin/env node
'use strict';

const { program } = require('commander');
const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');
const { URL } = require('url');

let chalk;
try {
  chalk = require('chalk');
} catch (e) {
  chalk = { red: s => s, green: s => s, yellow: s => s, cyan: s => s, bold: s => s, gray: s => s, blue: s => s };
}

const pkg = require('../package.json');

function extractLinks(content, filePath) {
  const links = [];
  // Markdown links: [text](url)
  const mdLinkRe = /\[([^\]]*)\]\(([^)]+)\)/g;
  let m;
  while ((m = mdLinkRe.exec(content)) !== null) {
    const line = content.slice(0, m.index).split('\n').length;
    links.push({ text: m[1], url: m[2].split(' ')[0].replace(/^<|>$/g, ''), line, file: filePath });
  }
  // Reference links: [text][ref] with [ref]: url
  const refDefs = {};
  const refDefRe = /^\[([^\]]+)\]:\s*(\S+)/gm;
  while ((m = refDefRe.exec(content)) !== null) {
    refDefs[m[1].toLowerCase()] = m[2];
  }
  const refUsageRe = /\[([^\]]+)\]\[([^\]]*)\]/g;
  while ((m = refUsageRe.exec(content)) !== null) {
    const ref = (m[2] || m[1]).toLowerCase();
    if (refDefs[ref]) {
      const line = content.slice(0, m.index).split('\n').length;
      links.push({ text: m[1], url: refDefs[ref], line, file: filePath });
    }
  }
  // Raw URLs in angle brackets: <https://...>
  const rawRe = /<(https?:\/\/[^>]+)>/g;
  while ((m = rawRe.exec(content)) !== null) {
    const line = content.slice(0, m.index).split('\n').length;
    links.push({ text: m[1], url: m[1], line, file: filePath });
  }
  return links;
}

function checkURL(url, options) {
  return new Promise(resolve => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return resolve({ url, status: 'skip', reason: 'non-http protocol' });
      }

      const mod = parsed.protocol === 'https:' ? https : http;
      const timeout = (options.timeout || 10) * 1000;

      const req = mod.request({
        hostname: parsed.hostname,
        port: parsed.port,
        path: parsed.pathname + parsed.search,
        method: 'HEAD',
        headers: {
          'User-Agent': 'mdlinks-checker/1.0.0 (link validator)',
          'Accept': 'text/html,application/xhtml+xml,*/*',
        },
        timeout,
      }, res => {
        const code = res.statusCode;
        if (code >= 200 && code < 300) {
          resolve({ url, status: 'ok', code });
        } else if (code >= 300 && code < 400 && !options.noFollow) {
          const location = res.headers.location;
          if (location) {
            const absolute = location.startsWith('http') ? location : new URL(location, url).href;
            checkURL(absolute, { ...options, noFollow: true }).then(r => resolve({ ...r, url, redirect: absolute }));
          } else {
            resolve({ url, status: 'redirect', code });
          }
        } else {
          resolve({ url, status: 'error', code });
        }
      });

      req.on('timeout', () => { req.destroy(); resolve({ url, status: 'timeout' }); });
      req.on('error', e => resolve({ url, status: 'error', reason: e.code || e.message }));
      req.end();
    } catch (e) {
      resolve({ url, status: 'error', reason: e.message });
    }
  });
}

function findMarkdownFiles(input, recursive) {
  const abs = path.resolve(input);
  if (!fs.existsSync(abs)) {
    console.error(chalk.red(`Not found: ${input}`));
    process.exit(1);
  }
  const stat = fs.statSync(abs);
  if (stat.isFile()) return [abs];

  const files = [];
  function walk(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory() && recursive && !entry.name.startsWith('.') && entry.name !== 'node_modules') {
        walk(full);
      } else if (entry.isFile() && /\.mdx?$/i.test(entry.name)) {
        files.push(full);
      }
    }
  }
  walk(abs);
  return files;
}

async function checkLinks(inputs, options) {
  const files = [];
  for (const input of inputs) {
    files.push(...findMarkdownFiles(input, options.recursive));
  }

  if (files.length === 0) {
    console.log(chalk.yellow('No Markdown files found.'));
    return;
  }

  console.log(chalk.bold(`\nmdlinks — checking ${files.length} file(s)\n`));

  // Collect all links
  const allLinks = [];
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    allLinks.push(...extractLinks(content, file));
  }

  // Filter external only
  const toCheck = options.localOnly
    ? allLinks.filter(l => !l.url.startsWith('http'))
    : options.externalOnly
      ? allLinks.filter(l => l.url.startsWith('http'))
      : allLinks;

  // Deduplicate URLs for fetching but keep per-file context
  const uniqueUrls = [...new Set(toCheck.filter(l => l.url.startsWith('http')).map(l => l.url))];
  const httpLinks = toCheck.filter(l => l.url.startsWith('http'));
  const nonHttpLinks = toCheck.filter(l => !l.url.startsWith('http'));

  console.log(chalk.cyan(`Found ${toCheck.length} link(s): ${httpLinks.length} external, ${nonHttpLinks.length} local/other`));
  console.log(chalk.cyan(`Checking ${uniqueUrls.length} unique external URLs...\n`));

  // Check URLs with concurrency limit
  const concurrency = options.concurrency || 5;
  const results = new Map();

  for (let i = 0; i < uniqueUrls.length; i += concurrency) {
    const batch = uniqueUrls.slice(i, i + concurrency);
    const batchResults = await Promise.all(batch.map(url => checkURL(url, options)));
    for (const r of batchResults) results.set(r.url, r);
    if (!options.quiet) {
      process.stderr.write(`\r  Checked ${Math.min(i + concurrency, uniqueUrls.length)}/${uniqueUrls.length}...`);
    }
  }
  if (!options.quiet) process.stderr.write('\n');

  // Report
  let broken = 0, ok = 0, redirected = 0, skipped = 0;
  const brokenLinks = [];

  for (const link of httpLinks) {
    const r = results.get(link.url);
    if (!r) continue;
    if (r.status === 'ok') ok++;
    else if (r.status === 'redirect') { redirected++; }
    else if (r.status === 'skip') skipped++;
    else {
      broken++;
      brokenLinks.push({ link, result: r });
    }
  }

  if (brokenLinks.length > 0) {
    console.log(chalk.red(`\nBroken links (${brokenLinks.length}):\n`));
    for (const { link, result } of brokenLinks) {
      const relFile = path.relative(process.cwd(), link.file);
      const codeStr = result.code ? ` [${result.code}]` : '';
      const reasonStr = result.reason ? ` (${result.reason})` : '';
      const timeoutStr = result.status === 'timeout' ? ' [TIMEOUT]' : '';
      console.log(`  ${chalk.red('✗')} ${relFile}:${link.line}`);
      console.log(`    ${chalk.bold(link.url)}${codeStr}${timeoutStr}${reasonStr}`);
      if (link.text) console.log(`    Text: "${link.text}"`);
      console.log('');
    }
  } else {
    console.log(chalk.green('\nAll external links are valid!\n'));
  }

  if (options.verbose || redirected > 0) {
    const redirectLinks = httpLinks.filter(l => results.get(l.url)?.status === 'redirect');
    if (redirectLinks.length > 0) {
      console.log(chalk.yellow(`\nRedirects (${redirectLinks.length}):\n`));
      for (const link of redirectLinks) {
        const r = results.get(link.url);
        const relFile = path.relative(process.cwd(), link.file);
        console.log(`  ${chalk.yellow('→')} ${relFile}:${link.line} [${r.code}]`);
        console.log(`    ${link.url}`);
      }
    }
  }

  console.log(chalk.bold('\nSummary:'));
  console.log(`  ${chalk.green(ok)} OK`);
  console.log(`  ${chalk.yellow(redirected)} redirected`);
  console.log(`  ${chalk.red(broken)} broken`);
  console.log(`  ${chalk.gray(skipped)} skipped`);
  console.log(`  ${toCheck.length} total links in ${files.length} file(s)\n`);

  if (options.json) {
    const report = brokenLinks.map(({ link, result }) => ({
      file: link.file,
      line: link.line,
      text: link.text,
      url: link.url,
      status: result.status,
      code: result.code,
      reason: result.reason,
    }));
    fs.writeFileSync(path.resolve(options.json), JSON.stringify(report, null, 2));
    console.log(chalk.cyan(`Report saved to: ${options.json}`));
  }

  if (broken > 0) process.exit(1);
}

program
  .name('mdlinks')
  .description('Check all Markdown links for broken URLs')
  .version(pkg.version)
  .argument('[inputs...]', 'Markdown files or directories to check (default: current dir)')
  .option('-r, --recursive', 'Recursively scan directories', true)
  .option('--no-recursive', 'Do not recurse into directories')
  .option('-e, --external-only', 'Check only external (http/https) links')
  .option('-l, --local-only', 'Check only local/relative links')
  .option('-t, --timeout <seconds>', 'Request timeout in seconds', '10')
  .option('-c, --concurrency <n>', 'Parallel requests', '5')
  .option('-q, --quiet', 'Suppress progress output')
  .option('-v, --verbose', 'Show redirects and all details')
  .option('--json <file>', 'Save broken links report as JSON')
  .action((inputs, options) => {
    const targets = inputs.length > 0 ? inputs : ['.'];
    checkLinks(targets, options).catch(e => {
      console.error(chalk.red(e.message));
      process.exit(1);
    });
  });

program.parse();
