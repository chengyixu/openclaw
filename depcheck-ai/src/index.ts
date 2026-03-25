#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import Table from 'cli-table3';
import * as https from 'https';
import * as http from 'http';
import * as fs from 'fs';
import * as path from 'path';
import * as semver from 'semver';

// ============================================================
// Types
// ============================================================

interface PackageJson {
  name?: string;
  version?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
}

interface NpmRegistryInfo {
  name: string;
  'dist-tags': Record<string, string>;
  versions: Record<string, any>;
  time: Record<string, string>;
}

interface Advisory {
  id: number;
  ghsa_id: string;
  severity: 'low' | 'moderate' | 'high' | 'critical';
  summary: string;
  vulnerable_versions: string;
  patched_versions: string | null;
  url: string;
}

interface DependencyReport {
  name: string;
  currentSpec: string;
  currentResolved: string | null;
  latestVersion: string;
  wantedVersion: string;
  updateType: 'major' | 'minor' | 'patch' | 'prerelease' | 'current' | 'unknown';
  isOutdated: boolean;
  daysSinceLatest: number;
  depType: 'prod' | 'dev' | 'peer' | 'optional';
  advisories: Advisory[];
  suggestedUpgrade: string | null;
  riskLevel: 'safe' | 'low' | 'medium' | 'high' | 'critical';
  lastPublished: string;
  deprecated?: string;
}

interface AuditResult {
  projectName: string;
  projectVersion: string;
  totalDeps: number;
  outdatedCount: number;
  vulnerableCount: number;
  deprecatedCount: number;
  reports: DependencyReport[];
  scannedAt: string;
  overallRisk: 'healthy' | 'attention' | 'warning' | 'danger';
}

// ============================================================
// HTTP helpers
// ============================================================

function httpGet(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith('https') ? https : http;
    const req = lib.get(url, { headers: { 'User-Agent': 'depcheck-ai/1.0.0' } }, (res) => {
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        httpGet(res.headers.location).then(resolve).catch(reject);
        return;
      }
      let data = '';
      res.on('data', (chunk: Buffer) => { data += chunk.toString(); });
      res.on('end', () => {
        if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
          resolve(data);
        } else {
          reject(new Error(`HTTP ${res.statusCode}: ${url}`));
        }
      });
    });
    req.on('error', reject);
    req.setTimeout(15000, () => { req.destroy(); reject(new Error(`Timeout: ${url}`)); });
  });
}

// ============================================================
// npm Registry API
// ============================================================

async function fetchPackageInfo(packageName: string): Promise<NpmRegistryInfo | null> {
  try {
    const encodedName = packageName.replace('/', '%2f');
    const data = await httpGet(`https://registry.npmjs.org/${encodedName}`);
    return JSON.parse(data);
  } catch {
    return null;
  }
}

// ============================================================
// GitHub Advisory Database (via npm audit bulk endpoint)
// ============================================================

async function fetchAdvisories(deps: Record<string, string>): Promise<Map<string, Advisory[]>> {
  const advisoryMap = new Map<string, Advisory[]>();

  // Use the npm audit endpoint (POST to /-/npm/v1/security/advisories/bulk)
  const payload = JSON.stringify(deps);

  return new Promise((resolve) => {
    const postData = Buffer.from(payload);
    const options = {
      hostname: 'registry.npmjs.org',
      path: '/-/npm/v1/security/advisories/bulk',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': postData.length,
        'User-Agent': 'depcheck-ai/1.0.0',
      },
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (chunk: Buffer) => { data += chunk.toString(); });
      res.on('end', () => {
        try {
          const result = JSON.parse(data);
          // result is { [packageName]: [advisory, ...] }
          for (const [pkg, advs] of Object.entries(result)) {
            if (Array.isArray(advs) && advs.length > 0) {
              advisoryMap.set(pkg, (advs as any[]).map((a: any) => ({
                id: a.id || 0,
                ghsa_id: a.github_advisory_id || a.ghsa_id || '',
                severity: a.severity || 'moderate',
                summary: a.title || a.overview || a.summary || 'Unknown advisory',
                vulnerable_versions: a.vulnerable_versions || '*',
                patched_versions: a.patched_versions || null,
                url: a.url || `https://github.com/advisories/${a.github_advisory_id || ''}`,
              })));
            }
          }
        } catch {
          // If the bulk endpoint fails, we'll just have no advisories
        }
        resolve(advisoryMap);
      });
    });

    req.on('error', () => resolve(advisoryMap));
    req.setTimeout(20000, () => { req.destroy(); resolve(advisoryMap); });
    req.write(postData);
    req.end();
  });
}

// ============================================================
// Analysis logic
// ============================================================

function resolveVersionFromSpec(spec: string, availableVersions: string[]): string | null {
  // Clean the spec (remove ^, ~, >=, etc.) and try to find a match
  const cleaned = semver.coerce(spec);
  if (cleaned) return cleaned.version;

  // Try maxSatisfying
  const matched = semver.maxSatisfying(availableVersions, spec);
  return matched;
}

function determineUpdateType(current: string, latest: string): DependencyReport['updateType'] {
  if (!semver.valid(current) || !semver.valid(latest)) return 'unknown';
  if (semver.eq(current, latest)) return 'current';
  if (semver.major(current) < semver.major(latest)) return 'major';
  if (semver.minor(current) < semver.minor(latest)) return 'minor';
  if (semver.patch(current) < semver.patch(latest)) return 'patch';
  if (semver.prerelease(latest)) return 'prerelease';
  return 'unknown';
}

function computeRiskLevel(report: Partial<DependencyReport>): DependencyReport['riskLevel'] {
  // Critical if any critical advisory
  if (report.advisories?.some(a => a.severity === 'critical')) return 'critical';
  if (report.advisories?.some(a => a.severity === 'high')) return 'high';
  if (report.deprecated) return 'high';
  if (report.advisories && report.advisories.length > 0) return 'medium';
  if (report.updateType === 'major' && (report.daysSinceLatest ?? 0) > 365) return 'medium';
  if (report.updateType === 'major') return 'low';
  if (report.isOutdated) return 'low';
  return 'safe';
}

function suggestUpgrade(report: Partial<DependencyReport>): string | null {
  if (!report.isOutdated && (!report.advisories || report.advisories.length === 0)) return null;

  // If there's a patched version for advisories, suggest that
  if (report.advisories && report.advisories.length > 0) {
    const patched = report.advisories
      .map(a => a.patched_versions)
      .filter(Boolean)
      .sort((a, b) => {
        const va = semver.coerce(a!);
        const vb = semver.coerce(b!);
        if (!va || !vb) return 0;
        return semver.compare(vb, va);
      });
    if (patched.length > 0 && patched[0]) {
      const patchedCoerced = semver.coerce(patched[0]);
      if (patchedCoerced) return `>=${patchedCoerced.version}`;
    }
  }

  // For outdated, suggest based on update type
  if (report.updateType === 'patch' || report.updateType === 'minor') {
    return `^${report.latestVersion}`;
  }
  if (report.updateType === 'major') {
    // Suggest wanted (latest minor/patch in current major) first, then mention latest
    if (report.wantedVersion && report.wantedVersion !== report.currentResolved) {
      return `^${report.wantedVersion} (safe), or ^${report.latestVersion} (major upgrade)`;
    }
    return `^${report.latestVersion} (major upgrade - review changelog)`;
  }

  return report.latestVersion ? `^${report.latestVersion}` : null;
}

function daysBetween(dateStr: string): number {
  const d = new Date(dateStr);
  const now = new Date();
  return Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
}

// ============================================================
// Scanning
// ============================================================

async function analyzeDependencies(
  deps: Record<string, string>,
  depType: DependencyReport['depType'],
  advisoryMap: Map<string, Advisory[]>,
  spinner: any,
  concurrency: number = 8,
): Promise<DependencyReport[]> {
  const reports: DependencyReport[] = [];
  const entries = Object.entries(deps);

  // Process in batches for concurrency
  for (let i = 0; i < entries.length; i += concurrency) {
    const batch = entries.slice(i, i + concurrency);
    spinner.text = `Checking ${depType} dependencies... (${Math.min(i + concurrency, entries.length)}/${entries.length})`;

    const batchResults = await Promise.all(
      batch.map(async ([name, spec]) => {
        const info = await fetchPackageInfo(name);
        if (!info) {
          return {
            name,
            currentSpec: spec,
            currentResolved: null,
            latestVersion: 'unknown',
            wantedVersion: 'unknown',
            updateType: 'unknown' as const,
            isOutdated: false,
            daysSinceLatest: 0,
            depType,
            advisories: advisoryMap.get(name) || [],
            suggestedUpgrade: null,
            riskLevel: 'low' as const,
            lastPublished: 'unknown',
          };
        }

        const latest = info['dist-tags']?.latest || 'unknown';
        const allVersions = Object.keys(info.versions || {});
        const currentResolved = resolveVersionFromSpec(spec, allVersions);
        const wanted = semver.maxSatisfying(allVersions, spec) || currentResolved || latest;
        const isOutdated = !!(currentResolved && latest && latest !== 'unknown' &&
          semver.valid(currentResolved) && semver.valid(latest) &&
          semver.lt(currentResolved, latest));
        const updateType = currentResolved ? determineUpdateType(currentResolved, latest) : 'unknown';
        const lastPublished = info.time?.[latest] || info.time?.modified || 'unknown';
        const daysSince = lastPublished !== 'unknown' ? daysBetween(lastPublished) : 0;
        const advisories = advisoryMap.get(name) || [];

        // Check deprecation
        const latestVersionData = info.versions?.[latest];
        const deprecated = latestVersionData?.deprecated;

        const partial: Partial<DependencyReport> = {
          name,
          currentSpec: spec,
          currentResolved,
          latestVersion: latest,
          wantedVersion: wanted,
          updateType,
          isOutdated,
          daysSinceLatest: daysSince,
          depType,
          advisories,
          deprecated,
          lastPublished,
        };

        partial.riskLevel = computeRiskLevel(partial);
        partial.suggestedUpgrade = suggestUpgrade(partial);

        return partial as DependencyReport;
      }),
    );

    reports.push(...batchResults);
  }

  return reports;
}

// ============================================================
// Output formatters
// ============================================================

function severityColor(severity: string): string {
  switch (severity) {
    case 'critical': return chalk.bgRed.white.bold(` ${severity.toUpperCase()} `);
    case 'high': return chalk.red.bold(severity);
    case 'moderate': return chalk.yellow(severity);
    case 'medium': return chalk.yellow(severity);
    case 'low': return chalk.blue(severity);
    case 'safe': return chalk.green(severity);
    default: return severity;
  }
}

function riskColor(risk: string): string {
  switch (risk) {
    case 'critical': return chalk.bgRed.white.bold(` CRITICAL `);
    case 'high': return chalk.red.bold('HIGH');
    case 'medium': return chalk.yellow.bold('MEDIUM');
    case 'low': return chalk.blue('low');
    case 'safe': return chalk.green('safe');
    default: return risk;
  }
}

function updateTypeIcon(type: string): string {
  switch (type) {
    case 'major': return chalk.red('\u25B2 major');
    case 'minor': return chalk.yellow('\u25B3 minor');
    case 'patch': return chalk.green('\u25CB patch');
    case 'current': return chalk.green('\u2713 current');
    default: return chalk.gray('? unknown');
  }
}

function renderReport(result: AuditResult, options: { json?: boolean; verbose?: boolean }): void {
  if (options.json) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  console.log('');
  console.log(chalk.bold.cyan('\u250C\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510'));
  console.log(chalk.bold.cyan('\u2502  depcheck-ai  Dependency Audit Report     \u2502'));
  console.log(chalk.bold.cyan('\u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518'));
  console.log('');
  console.log(chalk.white(`  Project: ${chalk.bold(result.projectName)} v${result.projectVersion}`));
  console.log(chalk.white(`  Scanned: ${result.scannedAt}`));
  console.log('');

  // Summary stats
  const overallColor = result.overallRisk === 'healthy' ? chalk.green :
    result.overallRisk === 'attention' ? chalk.yellow :
    result.overallRisk === 'warning' ? chalk.red : chalk.bgRed.white;

  console.log(chalk.bold('  Summary'));
  console.log(chalk.gray('  \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500'));
  console.log(`  Total dependencies:   ${chalk.bold(String(result.totalDeps))}`);
  console.log(`  Outdated:             ${result.outdatedCount > 0 ? chalk.yellow.bold(String(result.outdatedCount)) : chalk.green('0')}`);
  console.log(`  Vulnerable:           ${result.vulnerableCount > 0 ? chalk.red.bold(String(result.vulnerableCount)) : chalk.green('0')}`);
  console.log(`  Deprecated:           ${result.deprecatedCount > 0 ? chalk.red.bold(String(result.deprecatedCount)) : chalk.green('0')}`);
  console.log(`  Overall health:       ${overallColor(result.overallRisk.toUpperCase())}`);
  console.log('');

  // Vulnerabilities section
  const vulnerableReports = result.reports.filter(r => r.advisories.length > 0);
  if (vulnerableReports.length > 0) {
    console.log(chalk.red.bold('  \u26A0 Security Vulnerabilities'));
    console.log(chalk.gray('  \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500'));
    for (const report of vulnerableReports) {
      for (const adv of report.advisories) {
        console.log(`  ${severityColor(adv.severity)}  ${chalk.bold(report.name)} @ ${report.currentSpec}`);
        console.log(`    ${adv.summary}`);
        if (adv.patched_versions) {
          console.log(`    ${chalk.green('Fix:')} upgrade to ${adv.patched_versions}`);
        }
        if (adv.url) {
          console.log(`    ${chalk.gray(adv.url)}`);
        }
        console.log('');
      }
    }
  }

  // Deprecated packages
  const deprecatedReports = result.reports.filter(r => r.deprecated);
  if (deprecatedReports.length > 0) {
    console.log(chalk.yellow.bold('  \u26A0 Deprecated Packages'));
    console.log(chalk.gray('  \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500'));
    for (const report of deprecatedReports) {
      console.log(`  ${chalk.yellow('\u2718')} ${chalk.bold(report.name)} @ ${report.currentSpec}`);
      console.log(`    ${chalk.gray(report.deprecated)}`);
      console.log('');
    }
  }

  // Outdated dependencies table
  const outdated = result.reports.filter(r => r.isOutdated);
  if (outdated.length > 0) {
    console.log(chalk.bold('  Outdated Dependencies'));
    console.log(chalk.gray('  \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500'));

    const table = new Table({
      head: [
        chalk.white.bold('Package'),
        chalk.white.bold('Current'),
        chalk.white.bold('Latest'),
        chalk.white.bold('Update'),
        chalk.white.bold('Risk'),
        chalk.white.bold('Type'),
      ],
      style: { head: [], border: ['gray'] },
      colWidths: [28, 12, 12, 12, 10, 6],
    });

    // Sort by risk level (critical first)
    const riskOrder = { critical: 0, high: 1, medium: 2, low: 3, safe: 4 };
    outdated.sort((a, b) => (riskOrder[a.riskLevel] ?? 4) - (riskOrder[b.riskLevel] ?? 4));

    for (const dep of outdated) {
      table.push([
        dep.name,
        dep.currentResolved || dep.currentSpec,
        dep.latestVersion,
        updateTypeIcon(dep.updateType),
        riskColor(dep.riskLevel),
        chalk.gray(dep.depType),
      ]);
    }

    console.log(table.toString());
    console.log('');
  }

  // Upgrade suggestions
  const withSuggestions = result.reports.filter(r => r.suggestedUpgrade);
  if (withSuggestions.length > 0 && (options.verbose || vulnerableReports.length > 0)) {
    console.log(chalk.bold('  Suggested Upgrades'));
    console.log(chalk.gray('  \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500'));
    for (const dep of withSuggestions) {
      const icon = dep.advisories.length > 0 ? chalk.red('\u26A0') : chalk.yellow('\u2191');
      console.log(`  ${icon} ${chalk.bold(dep.name)}: ${dep.currentSpec} \u2192 ${chalk.green(dep.suggestedUpgrade!)}`);
    }
    console.log('');
  }

  // All-clear message
  if (result.overallRisk === 'healthy') {
    console.log(chalk.green.bold('  \u2713 All dependencies are up to date and secure!'));
    console.log('');
  }

  // Quick fix command
  if (outdated.length > 0) {
    console.log(chalk.gray('  Quick fix (safe patch/minor updates):'));
    const safeUpdates = outdated.filter(d => d.updateType === 'patch' || d.updateType === 'minor');
    if (safeUpdates.length > 0) {
      const installCmd = safeUpdates.map(d => `${d.name}@latest`).join(' ');
      console.log(chalk.cyan(`  npm install ${installCmd}`));
    } else {
      console.log(chalk.gray('  No safe automatic updates available. Major upgrades require manual review.'));
    }
    console.log('');
  }
}

// ============================================================
// HTML Report
// ============================================================

function generateHtmlReport(result: AuditResult): string {
  const riskColors: Record<string, string> = {
    critical: '#dc2626', high: '#ef4444', medium: '#f59e0b',
    low: '#3b82f6', safe: '#22c55e',
  };

  const overallColors: Record<string, string> = {
    healthy: '#22c55e', attention: '#f59e0b',
    warning: '#ef4444', danger: '#dc2626',
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>depcheck-ai Report - ${result.projectName}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 900px; margin: 0 auto; padding: 2rem; background: #0f172a; color: #e2e8f0; }
  h1 { color: #38bdf8; border-bottom: 2px solid #1e3a5f; padding-bottom: 0.5rem; }
  .summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 1rem; margin: 1.5rem 0; }
  .stat { background: #1e293b; padding: 1rem; border-radius: 8px; text-align: center; }
  .stat-value { font-size: 2rem; font-weight: bold; }
  .stat-label { color: #94a3b8; font-size: 0.85rem; margin-top: 0.25rem; }
  .section { margin: 2rem 0; }
  .advisory { background: #1e293b; border-left: 4px solid; padding: 1rem; margin: 0.5rem 0; border-radius: 0 8px 8px 0; }
  table { width: 100%; border-collapse: collapse; margin: 1rem 0; }
  th { background: #1e293b; padding: 0.75rem; text-align: left; color: #38bdf8; }
  td { padding: 0.75rem; border-bottom: 1px solid #1e293b; }
  .badge { padding: 2px 8px; border-radius: 4px; font-size: 0.75rem; font-weight: bold; color: white; }
  .timestamp { color: #64748b; font-size: 0.85rem; }
</style>
</head>
<body>
<h1>depcheck-ai Audit Report</h1>
<p>${result.projectName} v${result.projectVersion} &mdash; <span class="timestamp">${result.scannedAt}</span></p>

<div class="summary">
  <div class="stat"><div class="stat-value">${result.totalDeps}</div><div class="stat-label">Total Dependencies</div></div>
  <div class="stat"><div class="stat-value" style="color:${result.outdatedCount > 0 ? '#f59e0b' : '#22c55e'}">${result.outdatedCount}</div><div class="stat-label">Outdated</div></div>
  <div class="stat"><div class="stat-value" style="color:${result.vulnerableCount > 0 ? '#ef4444' : '#22c55e'}">${result.vulnerableCount}</div><div class="stat-label">Vulnerable</div></div>
  <div class="stat"><div class="stat-value" style="color:${overallColors[result.overallRisk] || '#94a3b8'}">${result.overallRisk.toUpperCase()}</div><div class="stat-label">Overall Health</div></div>
</div>

${result.reports.filter(r => r.advisories.length > 0).map(r => `
<div class="section">
<h2>Security Vulnerabilities</h2>
${r.advisories.map(a => `
<div class="advisory" style="border-color: ${riskColors[a.severity] || '#94a3b8'}">
  <strong>${r.name}</strong> @ ${r.currentSpec} &mdash; <span class="badge" style="background:${riskColors[a.severity]}">${a.severity.toUpperCase()}</span>
  <p>${a.summary}</p>
  ${a.patched_versions ? `<p>Fix: upgrade to <code>${a.patched_versions}</code></p>` : ''}
</div>`).join('')}
</div>`).join('')}

<div class="section">
<h2>Dependency Status</h2>
<table>
<thead><tr><th>Package</th><th>Current</th><th>Latest</th><th>Update</th><th>Risk</th><th>Type</th></tr></thead>
<tbody>
${result.reports.map(r => `<tr>
  <td>${r.name}</td>
  <td>${r.currentResolved || r.currentSpec}</td>
  <td>${r.latestVersion}</td>
  <td>${r.updateType}</td>
  <td><span class="badge" style="background:${riskColors[r.riskLevel]}">${r.riskLevel}</span></td>
  <td>${r.depType}</td>
</tr>`).join('')}
</tbody>
</table>
</div>

<p class="timestamp">Generated by <a href="https://www.npmjs.com/package/@chengyixu/depcheck-ai" style="color:#38bdf8">depcheck-ai</a></p>
</body>
</html>`;
}

// ============================================================
// Main scan function
// ============================================================

async function scan(targetPath: string, options: {
  json?: boolean;
  verbose?: boolean;
  html?: string;
  dev?: boolean;
  peer?: boolean;
  prod?: boolean;
}): Promise<void> {
  // Find package.json
  let pkgPath: string;
  const resolved = path.resolve(targetPath);

  if (fs.existsSync(path.join(resolved, 'package.json'))) {
    pkgPath = path.join(resolved, 'package.json');
  } else if (resolved.endsWith('package.json') && fs.existsSync(resolved)) {
    pkgPath = resolved;
  } else {
    console.error(chalk.red(`Error: No package.json found at ${resolved}`));
    process.exit(1);
  }

  const pkgData: PackageJson = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));

  // Determine which dependency types to scan
  const scanProd = options.prod || (!options.dev && !options.peer);
  const scanDev = options.dev || (!options.prod && !options.peer);
  const scanPeer = options.peer || false;

  let allDeps: Record<string, string> = {};
  const depSections: { deps: Record<string, string>; type: DependencyReport['depType'] }[] = [];

  if (scanProd && pkgData.dependencies) {
    depSections.push({ deps: pkgData.dependencies, type: 'prod' });
    allDeps = { ...allDeps, ...pkgData.dependencies };
  }
  if (scanDev && pkgData.devDependencies) {
    depSections.push({ deps: pkgData.devDependencies, type: 'dev' });
    allDeps = { ...allDeps, ...pkgData.devDependencies };
  }
  if (scanPeer && pkgData.peerDependencies) {
    depSections.push({ deps: pkgData.peerDependencies, type: 'peer' });
    allDeps = { ...allDeps, ...pkgData.peerDependencies };
  }
  if (pkgData.optionalDependencies) {
    depSections.push({ deps: pkgData.optionalDependencies, type: 'optional' });
    allDeps = { ...allDeps, ...pkgData.optionalDependencies };
  }

  const totalDeps = Object.keys(allDeps).length;
  if (totalDeps === 0) {
    console.log(chalk.yellow('No dependencies found in package.json'));
    return;
  }

  console.log('');
  const spinner = ora({
    text: `Scanning ${totalDeps} dependencies...`,
    color: 'cyan',
  }).start();

  // Fetch advisories in bulk
  spinner.text = 'Checking security advisories...';
  const advisoryMap = await fetchAdvisories(allDeps);

  // Analyze each dependency section
  const allReports: DependencyReport[] = [];
  for (const section of depSections) {
    const reports = await analyzeDependencies(section.deps, section.type, advisoryMap, spinner);
    allReports.push(...reports);
  }

  spinner.succeed(`Scanned ${totalDeps} dependencies`);

  // Compute overall risk
  const vulnerableCount = allReports.filter(r => r.advisories.length > 0).length;
  const outdatedCount = allReports.filter(r => r.isOutdated).length;
  const deprecatedCount = allReports.filter(r => r.deprecated).length;
  const hasCritical = allReports.some(r => r.riskLevel === 'critical');
  const hasHigh = allReports.some(r => r.riskLevel === 'high');

  let overallRisk: AuditResult['overallRisk'] = 'healthy';
  if (hasCritical) overallRisk = 'danger';
  else if (hasHigh || vulnerableCount > 0) overallRisk = 'warning';
  else if (outdatedCount > totalDeps * 0.3) overallRisk = 'attention';
  else if (outdatedCount > 0) overallRisk = 'attention';

  const auditResult: AuditResult = {
    projectName: pkgData.name || path.basename(path.dirname(pkgPath)),
    projectVersion: pkgData.version || '0.0.0',
    totalDeps,
    outdatedCount,
    vulnerableCount,
    deprecatedCount,
    reports: allReports,
    scannedAt: new Date().toISOString(),
    overallRisk,
  };

  // Render
  renderReport(auditResult, options);

  // HTML output
  if (options.html) {
    const htmlPath = path.resolve(options.html);
    fs.writeFileSync(htmlPath, generateHtmlReport(auditResult));
    console.log(chalk.green(`  HTML report saved to ${htmlPath}`));
    console.log('');
  }

  // Exit code based on risk
  if (overallRisk === 'danger') process.exit(2);
  if (overallRisk === 'warning') process.exit(1);
}

// ============================================================
// CLI
// ============================================================

const program = new Command();

program
  .name('depcheck-ai')
  .description('AI-powered dependency audit tool - scan for outdated, vulnerable, and risky dependencies')
  .version('1.0.0')
  .argument('[path]', 'path to project or package.json', '.')
  .option('--json', 'output results as JSON')
  .option('--html <file>', 'save HTML report to file')
  .option('-v, --verbose', 'show detailed output with upgrade suggestions')
  .option('--dev', 'only scan devDependencies')
  .option('--prod', 'only scan production dependencies')
  .option('--peer', 'also scan peerDependencies')
  .action(async (targetPath: string, options) => {
    try {
      await scan(targetPath, options);
    } catch (err: any) {
      console.error(chalk.red(`Error: ${err.message}`));
      process.exit(1);
    }
  });

program.parse();
