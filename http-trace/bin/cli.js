#!/usr/bin/env node

'use strict';

const http = require('http');
const https = require('https');
const { URL } = require('url');
const { program } = require('commander');
const chalk = require('chalk');

const VERSION = '1.0.0';

program
  .name('http-trace')
  .version(VERSION)
  .description('Trace HTTP redirects and show the full chain with timing and headers')
  .argument('<url>', 'URL to trace')
  .option('-H, --headers', 'Show response headers for each hop')
  .option('-m, --max-redirects <n>', 'Maximum redirects to follow', '20')
  .option('-t, --timeout <ms>', 'Request timeout in milliseconds', '10000')
  .option('--json', 'Output results as JSON')
  .option('-q, --quiet', 'Only show final destination')
  .option('--user-agent <ua>', 'Custom User-Agent string', 'http-trace-cli/1.0.0')
  .parse(process.argv);

const opts = program.opts();
const [inputUrl] = program.args;

function colorStatus(code) {
  if (code >= 200 && code < 300) return chalk.green(code);
  if (code >= 300 && code < 400) return chalk.yellow(code);
  if (code >= 400 && code < 500) return chalk.red(code);
  if (code >= 500) return chalk.bgRed.white(code);
  return chalk.gray(code);
}

function formatBytes(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1048576).toFixed(1) + ' MB';
}

function formatDuration(ms) {
  if (ms < 1000) return ms + 'ms';
  return (ms / 1000).toFixed(2) + 's';
}

function makeRequest(urlString, timeout) {
  return new Promise((resolve, reject) => {
    let parsedUrl;
    try {
      parsedUrl = new URL(urlString);
    } catch (e) {
      return reject(new Error('Invalid URL: ' + urlString));
    }

    const lib = parsedUrl.protocol === 'https:' ? https : http;
    const start = Date.now();

    const options = {
      hostname: parsedUrl.hostname,
      port: parsedUrl.port || (parsedUrl.protocol === 'https:' ? 443 : 80),
      path: parsedUrl.pathname + parsedUrl.search,
      method: 'GET',
      headers: {
        'User-Agent': opts.userAgent,
        'Accept': '*/*'
      }
    };

    const req = lib.request(options, (res) => {
      const duration = Date.now() - start;
      let body = '';

      res.on('data', chunk => { body += chunk; });
      res.on('end', () => {
        resolve({
          url: urlString,
          statusCode: res.statusCode,
          statusMessage: res.statusMessage,
          headers: res.headers,
          duration,
          contentLength: parseInt(res.headers['content-length'] || body.length),
          body: body.slice(0, 200)
        });
      });
    });

    req.setTimeout(timeout, () => {
      req.destroy(new Error('Request timed out after ' + timeout + 'ms'));
    });

    req.on('error', (err) => {
      const duration = Date.now() - start;
      reject(Object.assign(err, { duration }));
    });

    req.end();
  });
}

async function trace(startUrl) {
  const hops = [];
  let currentUrl = startUrl;
  const maxRedirects = parseInt(opts.maxRedirects) || 20;
  const timeout = parseInt(opts.timeout) || 10000;

  for (let i = 0; i <= maxRedirects; i++) {
    let result;
    try {
      result = await makeRequest(currentUrl, timeout);
    } catch (err) {
      hops.push({
        hop: i + 1,
        url: currentUrl,
        error: err.message,
        duration: err.duration || 0
      });
      break;
    }

    const hop = {
      hop: i + 1,
      url: currentUrl,
      statusCode: result.statusCode,
      statusMessage: result.statusMessage,
      headers: result.headers,
      duration: result.duration,
      contentLength: result.contentLength,
      isRedirect: result.statusCode >= 300 && result.statusCode < 400
    };

    hops.push(hop);

    if (!hop.isRedirect) break;

    const location = result.headers['location'];
    if (!location) break;

    // Handle relative redirects
    try {
      currentUrl = new URL(location, currentUrl).toString();
    } catch {
      currentUrl = location;
    }

    if (i === maxRedirects) {
      hops.push({ hop: i + 2, url: currentUrl, error: 'Max redirects reached' });
    }
  }

  return hops;
}

async function main() {
  if (!inputUrl) {
    console.error(chalk.red('Error: URL is required'));
    console.error(chalk.gray('Usage: http-trace <url>'));
    process.exit(1);
  }

  let url = inputUrl;
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    url = 'https://' + url;
  }

  if (!opts.json && !opts.quiet) {
    console.log(chalk.bold.blue('\n  http-trace-cli v' + VERSION));
    console.log(chalk.gray('  Tracing: ') + chalk.white(url) + '\n');
  }

  const hops = await trace(url);

  if (opts.json) {
    console.log(JSON.stringify({ url, hops }, null, 2));
    process.exit(0);
  }

  if (opts.quiet) {
    const last = hops[hops.length - 1];
    if (last.error) {
      console.error(chalk.red('Error: ' + last.error));
      process.exit(1);
    }
    console.log(last.url);
    process.exit(last.statusCode >= 400 ? 1 : 0);
  }

  // Full output
  const totalTime = hops.reduce((sum, h) => sum + (h.duration || 0), 0);

  for (let i = 0; i < hops.length; i++) {
    const hop = hops[i];
    const isLast = i === hops.length - 1;
    const connector = isLast ? '└─' : '├─';

    if (hop.error) {
      console.log(chalk.red(`  ${connector} Hop ${hop.hop}: `) + chalk.gray(hop.url));
      console.log(chalk.red(`  ${isLast ? '   ' : '│  '}  Error: ${hop.error}\n`));
      continue;
    }

    const statusStr = colorStatus(hop.statusCode);
    const timeStr = chalk.cyan(formatDuration(hop.duration));
    const sizeStr = hop.contentLength ? chalk.gray(' ' + formatBytes(hop.contentLength)) : '';

    console.log(chalk.bold(`  ${connector} Hop ${hop.hop}: `) + statusStr +
      chalk.gray(' ' + hop.statusMessage) + '  ' + timeStr + sizeStr);
    console.log(chalk.gray(`  ${isLast ? '   ' : '│  '}  URL: `) + chalk.white(hop.url));

    if (hop.isRedirect) {
      const loc = hop.headers['location'];
      console.log(chalk.gray(`  │     → `) + chalk.yellow(loc || '(no location header)'));
    }

    if (opts.headers && hop.headers) {
      const importantHeaders = ['content-type', 'server', 'cache-control', 'x-powered-by',
        'strict-transport-security', 'cf-ray', 'x-amz-request-id', 'via'];
      const shown = [];
      for (const key of importantHeaders) {
        if (hop.headers[key]) {
          shown.push(chalk.gray(`  ${isLast ? '   ' : '│  '}  `) +
            chalk.blue(key + ': ') + chalk.gray(hop.headers[key]));
        }
      }
      if (shown.length) {
        console.log(shown.join('\n'));
      }
    }

    console.log();
  }

  // Summary
  const finalHop = hops[hops.length - 1];
  console.log(chalk.bold('  Summary'));
  console.log(chalk.gray('  ─────────────────────────────'));
  console.log(chalk.gray('  Hops:         ') + chalk.white(hops.length));
  console.log(chalk.gray('  Total time:   ') + chalk.cyan(formatDuration(totalTime)));
  console.log(chalk.gray('  Final status: ') + colorStatus(finalHop.statusCode || 0));
  console.log(chalk.gray('  Final URL:    ') + chalk.white(finalHop.url || inputUrl));
  console.log();

  process.exit(finalHop.statusCode >= 400 ? 1 : 0);
}

main().catch(err => {
  console.error(chalk.red('Error: ' + err.message));
  process.exit(1);
});
