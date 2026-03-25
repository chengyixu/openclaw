/**
 * Statistical analysis — counts by level, top IPs, busiest hours, top paths, response codes
 */

import { ParsedLogEntry, LogLevel } from './parser';

export interface LogStats {
  totalLines: number;
  levelCounts: Record<string, number>;
  topIPs: [string, number][];
  topPaths: [string, number][];
  topMethods: [string, number][];
  topStatus: [string, number][];
  hourlyDistribution: [string, number][];
  topUserAgents: [string, number][];
  bytesTotal: number;
  avgResponseSize: number;
  timeRange: { earliest?: Date; latest?: Date };
  errRate: string;
}

function topN(map: Map<string, number>, n: number): [string, number][] {
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n);
}

export function computeStats(entries: ParsedLogEntry[], topCount: number = 10): LogStats {
  const levelCounts = new Map<string, number>();
  const ipCounts = new Map<string, number>();
  const pathCounts = new Map<string, number>();
  const methodCounts = new Map<string, number>();
  const statusCounts = new Map<string, number>();
  const hourlyCounts = new Map<string, number>();
  const uaCounts = new Map<string, number>();
  let bytesTotal = 0;
  let sizeCount = 0;
  let earliest: Date | undefined;
  let latest: Date | undefined;
  let errorCount = 0;

  for (const entry of entries) {
    // Level
    const lvl = entry.level || 'unknown';
    levelCounts.set(lvl, (levelCounts.get(lvl) || 0) + 1);
    if (lvl === 'error' || lvl === 'crit' || lvl === 'alert' || lvl === 'emerg') {
      errorCount++;
    }

    // IP
    if (entry.ip) {
      ipCounts.set(entry.ip, (ipCounts.get(entry.ip) || 0) + 1);
    }

    // Path
    if (entry.path) {
      pathCounts.set(entry.path, (pathCounts.get(entry.path) || 0) + 1);
    }

    // Method
    if (entry.method) {
      methodCounts.set(entry.method, (methodCounts.get(entry.method) || 0) + 1);
    }

    // Status
    if (entry.status !== undefined) {
      const s = String(entry.status);
      statusCounts.set(s, (statusCounts.get(s) || 0) + 1);
    }

    // Hourly
    if (entry.timestamp) {
      const h = String(entry.timestamp.getHours()).padStart(2, '0') + ':00';
      hourlyCounts.set(h, (hourlyCounts.get(h) || 0) + 1);

      if (!earliest || entry.timestamp < earliest) earliest = entry.timestamp;
      if (!latest || entry.timestamp > latest) latest = entry.timestamp;
    }

    // User Agent
    if (entry.userAgent) {
      const ua = entry.userAgent.length > 60 ? entry.userAgent.slice(0, 60) + '...' : entry.userAgent;
      uaCounts.set(ua, (uaCounts.get(ua) || 0) + 1);
    }

    // Bytes
    if (entry.size && entry.size > 0) {
      bytesTotal += entry.size;
      sizeCount++;
    }
  }

  // Sort hourly by hour key
  const hourlyArr: [string, number][] = [...hourlyCounts.entries()].sort((a, b) => a[0].localeCompare(b[0]));

  return {
    totalLines: entries.length,
    levelCounts: Object.fromEntries(levelCounts),
    topIPs: topN(ipCounts, topCount),
    topPaths: topN(pathCounts, topCount),
    topMethods: topN(methodCounts, topCount),
    topStatus: topN(statusCounts, topCount),
    hourlyDistribution: hourlyArr,
    topUserAgents: topN(uaCounts, topCount),
    bytesTotal,
    avgResponseSize: sizeCount > 0 ? Math.round(bytesTotal / sizeCount) : 0,
    timeRange: { earliest, latest },
    errRate: entries.length > 0 ? (errorCount / entries.length * 100).toFixed(2) + '%' : '0%',
  };
}

export function formatStats(stats: LogStats, chalk: typeof import('chalk')): string {
  const lines: string[] = [];
  const c = chalk;

  lines.push(c.bold.cyan('=== Log Statistics ==='));
  lines.push('');

  // Summary
  lines.push(c.bold('Summary'));
  lines.push(`  Total lines:     ${c.yellow(String(stats.totalLines))}`);
  lines.push(`  Error rate:      ${c.red(stats.errRate)}`);
  if (stats.timeRange.earliest && stats.timeRange.latest) {
    lines.push(`  Time range:      ${c.green(stats.timeRange.earliest.toISOString())} to ${c.green(stats.timeRange.latest.toISOString())}`);
  }
  if (stats.bytesTotal > 0) {
    lines.push(`  Total bytes:     ${c.yellow(formatBytes(stats.bytesTotal))}`);
    lines.push(`  Avg response:    ${c.yellow(formatBytes(stats.avgResponseSize))}`);
  }
  lines.push('');

  // Level counts
  if (Object.keys(stats.levelCounts).length > 0) {
    lines.push(c.bold('Log Levels'));
    const levelOrder: LogLevel[] = ['emerg', 'alert', 'crit', 'error', 'warn', 'notice', 'info', 'debug', 'unknown'];
    for (const lvl of levelOrder) {
      const count = stats.levelCounts[lvl];
      if (count) {
        const color = lvl === 'error' || lvl === 'crit' || lvl === 'alert' || lvl === 'emerg'
          ? c.red : lvl === 'warn' ? c.yellow : c.green;
        const bar = '|'.repeat(Math.min(50, Math.round(count / stats.totalLines * 50)));
        lines.push(`  ${lvl.padEnd(8)} ${color(String(count).padStart(8))}  ${c.dim(bar)}`);
      }
    }
    lines.push('');
  }

  // Top IPs
  if (stats.topIPs.length > 0) {
    lines.push(c.bold('Top IPs'));
    for (const [ip, count] of stats.topIPs) {
      lines.push(`  ${ip.padEnd(18)} ${c.yellow(String(count).padStart(8))}`);
    }
    lines.push('');
  }

  // Top paths
  if (stats.topPaths.length > 0) {
    lines.push(c.bold('Top Paths'));
    for (const [path, count] of stats.topPaths) {
      const display = path.length > 50 ? path.slice(0, 50) + '...' : path;
      lines.push(`  ${display.padEnd(53)} ${c.yellow(String(count).padStart(8))}`);
    }
    lines.push('');
  }

  // Top methods
  if (stats.topMethods.length > 0) {
    lines.push(c.bold('HTTP Methods'));
    for (const [method, count] of stats.topMethods) {
      lines.push(`  ${method.padEnd(10)} ${c.yellow(String(count).padStart(8))}`);
    }
    lines.push('');
  }

  // Status codes
  if (stats.topStatus.length > 0) {
    lines.push(c.bold('Status Codes'));
    for (const [status, count] of stats.topStatus) {
      const s = parseInt(status);
      const color = s >= 500 ? c.red : s >= 400 ? c.yellow : s >= 300 ? c.cyan : c.green;
      lines.push(`  ${color(status.padEnd(6))} ${c.yellow(String(count).padStart(8))}`);
    }
    lines.push('');
  }

  // Hourly distribution
  if (stats.hourlyDistribution.length > 0) {
    lines.push(c.bold('Hourly Distribution'));
    const maxHourly = Math.max(...stats.hourlyDistribution.map(h => h[1]));
    for (const [hour, count] of stats.hourlyDistribution) {
      const barLen = maxHourly > 0 ? Math.round(count / maxHourly * 40) : 0;
      const bar = '#'.repeat(barLen);
      lines.push(`  ${hour}  ${String(count).padStart(8)}  ${c.blue(bar)}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return (bytes / Math.pow(1024, i)).toFixed(1) + ' ' + units[i];
}
