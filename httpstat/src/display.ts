import { c, colorize, statusColor } from './colors';
import { HttpResult, TimingResult, RedirectEntry } from './types';

const BAR_WIDTH = 40;

function formatMs(ms: number): string {
  if (ms < 1) return `${(ms * 1000).toFixed(0)}us`;
  if (ms < 1000) return `${ms.toFixed(1)}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function makeBar(width: number, color: string): string {
  return color + '\u2588'.repeat(Math.max(1, Math.round(width))) + c.reset;
}

function makeWaterfallBar(offset: number, width: number, color: string): string {
  const spaces = ' '.repeat(Math.max(0, Math.round(offset)));
  const bar = color + '\u2588'.repeat(Math.max(1, Math.round(width))) + c.reset;
  return spaces + bar;
}

export function displayResult(result: HttpResult): void {
  const t = result.timing;
  const total = t.total;

  // Header
  console.log();
  console.log(colorize('  httpstat', c.bold, c.cyan) + colorize(' - HTTP request timing visualization', c.dim));
  console.log(colorize('  ' + '\u2500'.repeat(50), c.dim));
  console.log();

  // Request info
  const sc = statusColor(result.statusCode);
  console.log(
    `  ${colorize(result.method, c.bold, c.white)} ${colorize(result.url, c.underline, c.cyan)}`
  );
  if (result.ip) {
    console.log(`  ${colorize('Connected to', c.dim)} ${colorize(result.ip, c.white)}`);
  }
  console.log();

  // Status
  console.log(
    `  ${colorize('Status:', c.dim)} ${colorize(String(result.statusCode) + ' ' + result.statusText, c.bold, sc)}`
  );
  console.log();

  // Redirect chain
  if (result.redirectChain.length > 0) {
    console.log(colorize('  Redirect Chain:', c.bold, c.yellow));
    for (const redir of result.redirectChain) {
      console.log(
        `    ${colorize(String(redir.statusCode), c.yellow)} ${colorize(redir.url, c.dim)} ${colorize('\u2192', c.yellow)} ${redir.location} ${colorize('(' + formatMs(redir.timing) + ')', c.dim)}`
      );
    }
    console.log();
  }

  // Timing waterfall
  console.log(colorize('  Timing Breakdown:', c.bold, c.white));
  console.log();

  const phases: { name: string; duration: number; start: number; color: string; label: string }[] = [
    { name: 'DNS Lookup', duration: t.dnsLookup, start: t.dnsStart, color: c.cyan, label: 'dns' },
    { name: 'TCP Connect', duration: t.tcpConnect, start: t.tcpStart, color: c.green, label: 'tcp' },
    { name: 'TLS Handshake', duration: t.tlsHandshake, start: t.tlsStart, color: c.yellow, label: 'tls' },
    { name: 'Server Processing', duration: t.serverProcessing, start: t.serverStart, color: c.magenta, label: 'server' },
    { name: 'Content Transfer', duration: t.contentTransfer, start: t.transferStart, color: c.blue, label: 'transfer' },
  ];

  // Filter out zero-duration phases (e.g., TLS for HTTP)
  const activePhases = phases.filter(p => p.duration > 0.01);

  const nameWidth = 20;
  const timeWidth = 10;

  for (const phase of activePhases) {
    const barOffset = total > 0 ? (phase.start / total) * BAR_WIDTH : 0;
    const barWidth = total > 0 ? (phase.duration / total) * BAR_WIDTH : 1;
    const paddedName = phase.name.padEnd(nameWidth);
    const paddedTime = formatMs(phase.duration).padStart(timeWidth);

    console.log(
      `  ${colorize(paddedName, c.dim)} ${makeWaterfallBar(barOffset, barWidth, phase.color)} ${colorize(paddedTime, c.bold, phase.color)}`
    );
  }

  console.log();
  console.log(colorize('  ' + '\u2500'.repeat(nameWidth + BAR_WIDTH + timeWidth + 4), c.dim));

  // Total
  console.log(
    `  ${'Total'.padEnd(nameWidth)} ${makeBar(BAR_WIDTH, c.white)} ${colorize(formatMs(total).padStart(timeWidth), c.bold, c.white)}`
  );
  console.log();

  // Composed timing (like httpstat python)
  const namelookup = t.dnsLookup;
  const connect = namelookup + t.tcpConnect;
  const pretransfer = connect + t.tlsHandshake;
  const starttransfer = pretransfer + t.serverProcessing;

  console.log(colorize('  Composed Timing:', c.bold, c.white));
  console.log(
    `    ${colorize('namelookup:', c.cyan)}   ${colorize(formatMs(namelookup).padStart(8), c.bold)}`
  );
  console.log(
    `    ${colorize('connect:', c.green)}      ${colorize(formatMs(connect).padStart(8), c.bold)}`
  );
  console.log(
    `    ${colorize('pretransfer:', c.yellow)} ${colorize(formatMs(pretransfer).padStart(8), c.bold)}`
  );
  console.log(
    `    ${colorize('starttransfer:', c.magenta)} ${colorize(formatMs(starttransfer).padStart(8), c.bold)}`
  );
  console.log(
    `    ${colorize('total:', c.white)}         ${colorize(formatMs(total).padStart(8), c.bold)}`
  );
  console.log();

  // Response headers
  console.log(colorize('  Response Headers:', c.bold, c.white));
  const headerKeys = Object.keys(result.headers);
  for (const key of headerKeys) {
    console.log(
      `    ${colorize(key + ':', c.cyan)} ${colorize(result.headers[key], c.dim)}`
    );
  }
  console.log();

  // Body info
  console.log(
    `  ${colorize('Body:', c.dim)} ${colorize(formatBytes(result.bodySize), c.bold)} received`
  );
  console.log();
}

export function displayMultiResult(results: HttpResult[]): void {
  const timings = results.map(r => r.timing);
  const avg = (fn: (t: TimingResult) => number) =>
    timings.reduce((sum, t) => sum + fn(t), 0) / timings.length;
  const min = (fn: (t: TimingResult) => number) =>
    Math.min(...timings.map(fn));
  const max = (fn: (t: TimingResult) => number) =>
    Math.max(...timings.map(fn));

  console.log();
  console.log(colorize(`  Timing Statistics (${results.length} requests):`, c.bold, c.white));
  console.log();

  const phases: { name: string; fn: (t: TimingResult) => number; color: string }[] = [
    { name: 'DNS Lookup', fn: t => t.dnsLookup, color: c.cyan },
    { name: 'TCP Connect', fn: t => t.tcpConnect, color: c.green },
    { name: 'TLS Handshake', fn: t => t.tlsHandshake, color: c.yellow },
    { name: 'Server Processing', fn: t => t.serverProcessing, color: c.magenta },
    { name: 'Content Transfer', fn: t => t.contentTransfer, color: c.blue },
    { name: 'Total', fn: t => t.total, color: c.white },
  ];

  const nameWidth = 20;
  const header = `  ${'Phase'.padEnd(nameWidth)} ${'Min'.padStart(10)} ${'Avg'.padStart(10)} ${'Max'.padStart(10)}`;
  console.log(colorize(header, c.dim));
  console.log(colorize('  ' + '\u2500'.repeat(nameWidth + 33), c.dim));

  for (const phase of phases) {
    if (avg(phase.fn) < 0.01 && phase.name !== 'Total') continue;
    const line = `  ${phase.name.padEnd(nameWidth)} ${formatMs(min(phase.fn)).padStart(10)} ${formatMs(avg(phase.fn)).padStart(10)} ${formatMs(max(phase.fn)).padStart(10)}`;
    console.log(colorize(line, phase.color));
  }
  console.log();
}

export function displayCompare(result1: HttpResult, result2: HttpResult): void {
  console.log();
  console.log(colorize('  URL Comparison:', c.bold, c.white));
  console.log(colorize('  ' + '\u2500'.repeat(70), c.dim));
  console.log();

  const nameWidth = 20;
  const colWidth = 15;

  // Header row
  console.log(
    `  ${'Phase'.padEnd(nameWidth)} ${colorize(truncate(result1.url, colWidth).padStart(colWidth), c.cyan)} ${colorize(truncate(result2.url, colWidth).padStart(colWidth), c.green)} ${'Delta'.padStart(colWidth)}`
  );
  console.log(colorize('  ' + '\u2500'.repeat(nameWidth + colWidth * 3 + 3), c.dim));

  const phases: { name: string; fn: (t: TimingResult) => number }[] = [
    { name: 'DNS Lookup', fn: t => t.dnsLookup },
    { name: 'TCP Connect', fn: t => t.tcpConnect },
    { name: 'TLS Handshake', fn: t => t.tlsHandshake },
    { name: 'Server Processing', fn: t => t.serverProcessing },
    { name: 'Content Transfer', fn: t => t.contentTransfer },
    { name: 'Total', fn: t => t.total },
  ];

  for (const phase of phases) {
    const v1 = phase.fn(result1.timing);
    const v2 = phase.fn(result2.timing);
    if (v1 < 0.01 && v2 < 0.01 && phase.name !== 'Total') continue;

    const diff = v2 - v1;
    const diffColor = diff > 0 ? c.red : c.green;
    const diffStr = (diff > 0 ? '+' : '') + formatMs(diff);

    console.log(
      `  ${phase.name.padEnd(nameWidth)} ${colorize(formatMs(v1).padStart(colWidth), c.cyan)} ${colorize(formatMs(v2).padStart(colWidth), c.green)} ${colorize(diffStr.padStart(colWidth), diffColor)}`
    );
  }

  console.log();

  // Status codes
  const sc1 = statusColor(result1.statusCode);
  const sc2 = statusColor(result2.statusCode);
  console.log(
    `  ${'Status'.padEnd(nameWidth)} ${colorize(String(result1.statusCode).padStart(colWidth), sc1)} ${colorize(String(result2.statusCode).padStart(colWidth), sc2)}`
  );
  console.log(
    `  ${'Size'.padEnd(nameWidth)} ${formatBytes(result1.bodySize).padStart(colWidth)} ${formatBytes(result2.bodySize).padStart(colWidth)}`
  );
  console.log();
}

function truncate(str: string, max: number): string {
  if (str.length <= max) return str;
  return str.slice(0, max - 3) + '...';
}

export function displayJsonResult(result: HttpResult): void {
  const output = {
    url: result.url,
    method: result.method,
    status: {
      code: result.statusCode,
      text: result.statusText,
    },
    timing: {
      dnsLookup: round(result.timing.dnsLookup),
      tcpConnect: round(result.timing.tcpConnect),
      tlsHandshake: round(result.timing.tlsHandshake),
      serverProcessing: round(result.timing.serverProcessing),
      contentTransfer: round(result.timing.contentTransfer),
      total: round(result.timing.total),
    },
    headers: result.headers,
    bodySize: result.bodySize,
    ip: result.ip,
    redirectChain: result.redirectChain,
  };
  console.log(JSON.stringify(output, null, 2));
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}
