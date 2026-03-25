import chalk from 'chalk';
import { DepNode } from './resolver';
import { getLatestVersion, formatSize } from './registry';

// ── Outdated detection ──────────────────────────────────────────────

export async function findOutdated(root: DepNode): Promise<Map<string, string>> {
  const outdated = new Map<string, string>();
  const allDeps = collectAllDeps(root);

  const batchSize = 10;
  const entries = [...allDeps.entries()];

  for (let i = 0; i < entries.length; i += batchSize) {
    const batch = entries.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async ([name, currentVersion]) => {
        const latest = await getLatestVersion(name);
        if (latest && latest !== currentVersion) {
          outdated.set(name, latest);
        }
      })
    );
  }

  return outdated;
}

function collectAllDeps(node: DepNode, map: Map<string, string> = new Map()): Map<string, string> {
  if (node.resolvedVersion && !map.has(node.name)) {
    map.set(node.name, node.resolvedVersion);
  }
  for (const child of node.dependencies) {
    if (!child.isCircular) {
      collectAllDeps(child, map);
    }
  }
  return map;
}

// ── Circular dependency detection ───────────────────────────────────

export interface CircularPath {
  path: string[];
}

export function findCircularDeps(root: DepNode): CircularPath[] {
  const circulars: CircularPath[] = [];
  walkForCircular(root, [], circulars);
  return circulars;
}

function walkForCircular(node: DepNode, path: string[], results: CircularPath[]): void {
  if (node.isCircular) {
    results.push({ path: [...path, node.name] });
    return;
  }
  for (const child of node.dependencies) {
    walkForCircular(child, [...path, node.name], results);
  }
}

export function formatCircularReport(circulars: CircularPath[], useColor: boolean = true): string {
  if (circulars.length === 0) {
    return useColor
      ? chalk.green('\n  No circular dependencies detected.')
      : '\n  No circular dependencies detected.';
  }

  const lines: string[] = [];
  const header = `\n  Found ${circulars.length} circular dependency chain(s):\n`;
  lines.push(useColor ? chalk.red.bold(header) : header);

  for (const c of circulars) {
    const chain = c.path.join(' -> ');
    lines.push(useColor ? `  ${chalk.yellow('\u26A0')} ${chalk.red(chain)}` : `  ! ${chain}`);
  }

  return lines.join('\n');
}

// ── Duplicate detection ─────────────────────────────────────────────

export interface DuplicateInfo {
  name: string;
  versions: string[];
  count: number;
}

export function findDuplicates(root: DepNode): DuplicateInfo[] {
  const versionMap = new Map<string, Set<string>>();
  collectVersions(root, versionMap);

  const duplicates: DuplicateInfo[] = [];
  for (const [name, versions] of versionMap) {
    if (versions.size > 1) {
      duplicates.push({
        name,
        versions: [...versions],
        count: versions.size,
      });
    }
  }

  return duplicates.sort((a, b) => b.count - a.count);
}

function collectVersions(node: DepNode, map: Map<string, Set<string>>): void {
  if (node.resolvedVersion) {
    if (!map.has(node.name)) {
      map.set(node.name, new Set());
    }
    map.get(node.name)!.add(node.resolvedVersion);
  }
  for (const child of node.dependencies) {
    if (!child.isCircular) {
      collectVersions(child, map);
    }
  }
}

export function formatDuplicateReport(duplicates: DuplicateInfo[], useColor: boolean = true): string {
  if (duplicates.length === 0) {
    return useColor
      ? chalk.green('\n  No duplicate dependencies found.')
      : '\n  No duplicate dependencies found.';
  }

  const lines: string[] = [];
  const header = `\n  Found ${duplicates.length} duplicate package(s):\n`;
  lines.push(useColor ? chalk.yellow.bold(header) : header);

  for (const d of duplicates) {
    const versions = d.versions.join(', ');
    if (useColor) {
      lines.push(`  ${chalk.red(d.name)} ${chalk.gray(`(${d.count} versions: ${versions})`)}`);
    } else {
      lines.push(`  ${d.name} (${d.count} versions: ${versions})`);
    }
  }

  return lines.join('\n');
}

// ── License audit ───────────────────────────────────────────────────

export interface LicenseSummary {
  license: string;
  packages: string[];
}

export function summarizeLicenses(root: DepNode): LicenseSummary[] {
  const licMap = new Map<string, string[]>();
  collectLicenses(root, licMap);

  const summaries: LicenseSummary[] = [];
  for (const [license, packages] of licMap) {
    summaries.push({ license, packages: packages.sort() });
  }

  return summaries.sort((a, b) => b.packages.length - a.packages.length);
}

function collectLicenses(node: DepNode, map: Map<string, string[]>): void {
  if (node.license) {
    const lic = node.license;
    if (!map.has(lic)) {
      map.set(lic, []);
    }
    map.get(lic)!.push(node.name);
  }
  for (const child of node.dependencies) {
    if (!child.isCircular) {
      collectLicenses(child, map);
    }
  }
}

export function formatLicenseReport(summaries: LicenseSummary[], useColor: boolean = true): string {
  const lines: string[] = [];
  const header = `\n  License Summary (${summaries.length} unique license(s)):\n`;
  lines.push(useColor ? chalk.bold(header) : header);

  const permissive = ['MIT', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', '0BSD', 'Unlicense', 'CC0-1.0'];

  for (const s of summaries) {
    const isOk = permissive.some((l) => s.license.toUpperCase().includes(l.toUpperCase()));
    const icon = isOk ? (useColor ? chalk.green('\u2713') : '+') : useColor ? chalk.red('\u2717') : 'x';
    const licLabel = useColor
      ? isOk
        ? chalk.green(s.license)
        : chalk.red(s.license)
      : s.license;

    lines.push(`  ${icon} ${licLabel} ${chalk.gray(`(${s.packages.length} packages)`)}`);
    for (const pkg of s.packages.slice(0, 10)) {
      lines.push(useColor ? `      ${chalk.gray(pkg)}` : `      ${pkg}`);
    }
    if (s.packages.length > 10) {
      lines.push(useColor ? `      ${chalk.gray(`... and ${s.packages.length - 10} more`)}` : `      ... and ${s.packages.length - 10} more`);
    }
  }

  return lines.join('\n');
}

// ── Stats ───────────────────────────────────────────────────────────

export function countNodes(node: DepNode): number {
  let count = 1;
  for (const child of node.dependencies) {
    if (!child.isCircular) {
      count += countNodes(child);
    }
  }
  return count;
}

export function totalSize(node: DepNode): number {
  let size = node.size || 0;
  for (const child of node.dependencies) {
    if (!child.isCircular) {
      size += totalSize(child);
    }
  }
  return size;
}

export function formatStats(root: DepNode, useColor: boolean = true): string {
  const total = countNodes(root) - 1; // exclude root
  const directDeps = root.dependencies.filter((d) => !d.isDev).length;
  const devDeps = root.dependencies.filter((d) => d.isDev).length;
  const size = totalSize(root);

  const lines: string[] = [];
  lines.push('');
  lines.push(useColor ? chalk.bold('  Summary:') : '  Summary:');
  lines.push(`  Direct dependencies: ${useColor ? chalk.cyan(String(directDeps)) : directDeps}`);
  if (devDeps > 0) {
    lines.push(`  Dev dependencies: ${useColor ? chalk.cyan(String(devDeps)) : devDeps}`);
  }
  lines.push(`  Total packages: ${useColor ? chalk.cyan(String(total)) : total}`);
  if (size > 0) {
    lines.push(`  Total size: ${useColor ? chalk.magenta(formatSize(size)) : formatSize(size)}`);
  }

  return lines.join('\n');
}

// ── Diff ────────────────────────────────────────────────────────────

export interface DiffResult {
  added: Array<{ name: string; version: string }>;
  removed: Array<{ name: string; version: string }>;
  changed: Array<{ name: string; from: string; to: string }>;
}

export function diffPackageJsons(
  pkg1: Record<string, string>,
  pkg2: Record<string, string>
): DiffResult {
  const result: DiffResult = { added: [], removed: [], changed: [] };

  for (const [name, version] of Object.entries(pkg2)) {
    if (!(name in pkg1)) {
      result.added.push({ name, version });
    } else if (pkg1[name] !== version) {
      result.changed.push({ name, from: pkg1[name], to: version });
    }
  }

  for (const [name, version] of Object.entries(pkg1)) {
    if (!(name in pkg2)) {
      result.removed.push({ name, version });
    }
  }

  return result;
}

export function formatDiffReport(diff: DiffResult, useColor: boolean = true): string {
  const lines: string[] = [];

  if (diff.added.length === 0 && diff.removed.length === 0 && diff.changed.length === 0) {
    return useColor ? chalk.green('\n  No differences found.') : '\n  No differences found.';
  }

  if (diff.added.length > 0) {
    lines.push(useColor ? chalk.green.bold('\n  Added:') : '\n  Added:');
    for (const d of diff.added) {
      lines.push(useColor ? `  ${chalk.green('+')} ${d.name}@${d.version}` : `  + ${d.name}@${d.version}`);
    }
  }

  if (diff.removed.length > 0) {
    lines.push(useColor ? chalk.red.bold('\n  Removed:') : '\n  Removed:');
    for (const d of diff.removed) {
      lines.push(useColor ? `  ${chalk.red('-')} ${d.name}@${d.version}` : `  - ${d.name}@${d.version}`);
    }
  }

  if (diff.changed.length > 0) {
    lines.push(useColor ? chalk.yellow.bold('\n  Changed:') : '\n  Changed:');
    for (const d of diff.changed) {
      if (useColor) {
        lines.push(`  ${chalk.yellow('~')} ${d.name} ${chalk.red(d.from)} ${chalk.gray('->')} ${chalk.green(d.to)}`);
      } else {
        lines.push(`  ~ ${d.name} ${d.from} -> ${d.to}`);
      }
    }
  }

  return lines.join('\n');
}
