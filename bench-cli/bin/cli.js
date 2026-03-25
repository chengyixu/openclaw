#!/usr/bin/env node
import { program } from 'commander';
import chalk from 'chalk';
import https from 'https';
import http from 'http';

function percentile(sortedArr, p) {
  if (sortedArr.length === 0) return 0;
  const idx = Math.ceil((p / 100) * sortedArr.length) - 1;
  return sortedArr[Math.max(0, Math.min(idx, sortedArr.length - 1))];
}

function makeRequest(urlObj, timeout) {
  return new Promise((resolve) => {
    const start = Date.now();
    const mod = urlObj.protocol === 'https:' ? https : http;
    const req = mod.request({
      hostname: urlObj.hostname,
      port: urlObj.port || (urlObj.protocol === 'https:' ? 443 : 80),
      path: urlObj.pathname + (urlObj.search || ''),
      method: 'GET',
      timeout,
      headers: { 'User-Agent': 'bench-cli/1.0.0' }
    }, (res) => {
      res.resume();
      res.on('end', () => {
        resolve({ ok: true, status: res.statusCode, ms: Date.now() - start });
      });
    });
    req.on('timeout', () => {
      req.destroy();
      resolve({ ok: false, status: 0, ms: timeout, error: 'timeout' });
    });
    req.on('error', (e) => {
      resolve({ ok: false, status: 0, ms: Date.now() - start, error: e.message });
    });
    req.end();
  });
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

program
  .name('bench')
  .description('Simple HTTP benchmarking tool — run N requests and report p50/p95/p99 latency stats')
  .version('1.0.0')
  .argument('<url>', 'URL to benchmark')
  .option('-n, --requests <n>', 'Total number of requests', '50')
  .option('-c, --concurrency <n>', 'Concurrent requests', '5')
  .option('-t, --timeout <ms>', 'Timeout per request in ms', '5000')
  .option('--delay <ms>', 'Delay between batches in ms', '0')
  .action(async (urlStr, opts) => {
    let urlObj;
    try {
      urlObj = new URL(urlStr);
    } catch {
      console.error(chalk.red(`Invalid URL: ${urlStr}`));
      process.exit(1);
    }

    const total = parseInt(opts.requests, 10) || 50;
    const concurrency = parseInt(opts.concurrency, 10) || 5;
    const timeout = parseInt(opts.timeout, 10) || 5000;
    const delay = parseInt(opts.delay, 10) || 0;

    console.log(chalk.bold('\nHTTP Benchmark'));
    console.log(chalk.gray('─'.repeat(50)));
    console.log(`  URL:         ${chalk.cyan(urlStr)}`);
    console.log(`  Requests:    ${chalk.white(total)}`);
    console.log(`  Concurrency: ${chalk.white(concurrency)}`);
    console.log(`  Timeout:     ${chalk.white(timeout + 'ms')}`);
    console.log(chalk.gray('─'.repeat(50)));
    console.log('');

    const results = [];
    let done = 0;
    const startAll = Date.now();

    process.stdout.write(chalk.gray('Running: '));

    // Process in batches
    for (let i = 0; i < total; i += concurrency) {
      const batch = Math.min(concurrency, total - i);
      const promises = Array.from({ length: batch }, () => makeRequest(urlObj, timeout));
      const batchResults = await Promise.all(promises);
      results.push(...batchResults);
      done += batch;
      process.stdout.write(chalk.green('.'));
      if (delay > 0 && i + concurrency < total) await sleep(delay);
    }

    console.log('\n');

    const totalMs = Date.now() - startAll;
    const successResults = results.filter(r => r.ok && r.status >= 200 && r.status < 400);
    const failResults = results.filter(r => !r.ok || r.status >= 400);
    const latencies = successResults.map(r => r.ms).sort((a, b) => a - b);

    const avg = latencies.length ? Math.round(latencies.reduce((s, v) => s + v, 0) / latencies.length) : 0;
    const min = latencies[0] || 0;
    const max = latencies[latencies.length - 1] || 0;
    const p50 = percentile(latencies, 50);
    const p95 = percentile(latencies, 95);
    const p99 = percentile(latencies, 99);

    const rps = (total / (totalMs / 1000)).toFixed(2);

    const statusCounts = {};
    results.forEach(r => {
      const k = r.status || 'error';
      statusCounts[k] = (statusCounts[k] || 0) + 1;
    });

    console.log(chalk.bold('Results:'));
    console.log(chalk.gray('─'.repeat(50)));
    console.log(`  Total requests:  ${chalk.white(total)}`);
    console.log(`  Successful:      ${chalk.green(successResults.length)}`);
    console.log(`  Failed:          ${failResults.length > 0 ? chalk.red(failResults.length) : chalk.green('0')}`);
    console.log(`  Total time:      ${chalk.white(totalMs + 'ms')}`);
    console.log(`  Requests/sec:    ${chalk.cyan(rps)}`);
    console.log('');
    console.log(chalk.bold('Latency (successful requests):'));
    console.log(chalk.gray('─'.repeat(50)));
    console.log(`  Min:  ${chalk.white(min + 'ms')}`);
    console.log(`  Avg:  ${chalk.white(avg + 'ms')}`);
    console.log(`  Max:  ${chalk.white(max + 'ms')}`);
    console.log(`  p50:  ${chalk.green(p50 + 'ms')}`);
    console.log(`  p95:  ${chalk.yellow(p95 + 'ms')}`);
    console.log(`  p99:  ${chalk.red(p99 + 'ms')}`);
    console.log('');
    console.log(chalk.bold('Status codes:'));
    console.log(chalk.gray('─'.repeat(50)));
    Object.entries(statusCounts).forEach(([code, count]) => {
      const color = String(code).startsWith('2') ? chalk.green : String(code).startsWith('4') || String(code).startsWith('5') ? chalk.red : chalk.yellow;
      console.log(`  ${color(code)}: ${count}`);
    });
    console.log('');
  });

program.parse();
