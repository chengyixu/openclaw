import chalk from 'chalk';
import Table from 'cli-table3';
import { PackageSize, VersionSize } from './api';

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  const val = bytes / Math.pow(1024, i);
  return `${val.toFixed(val < 10 ? 2 : 1)} ${units[i]}`;
}

export function parseBytes(input: string): number {
  const match = input.match(/^([\d.]+)\s*(b|kb|mb|gb)$/i);
  if (!match) throw new Error(`Invalid size format: "${input}". Use format like 500kb, 1mb, etc.`);
  const val = parseFloat(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers: Record<string, number> = { b: 1, kb: 1024, mb: 1024 * 1024, gb: 1024 * 1024 * 1024 };
  return Math.round(val * multipliers[unit]);
}

function sizeColor(bytes: number): (text: string) => string {
  if (bytes < 10 * 1024) return chalk.green;
  if (bytes < 50 * 1024) return chalk.yellow;
  return chalk.red;
}

export function printPackageSize(pkg: PackageSize): void {
  console.log('');
  console.log(chalk.bold(`  ${pkg.name}`) + chalk.gray(`@${pkg.version}`));
  console.log('');

  const table = new Table({
    chars: { top: '', 'top-mid': '', 'top-left': '', 'top-right': '', bottom: '', 'bottom-mid': '', 'bottom-left': '', 'bottom-right': '', left: '  ', 'left-mid': '', mid: '', 'mid-mid': '', right: '', 'right-mid': '', middle: '  ' },
    style: { 'padding-left': 0, 'padding-right': 0 },
  });

  table.push(
    [chalk.gray('Install size'), pkg.installSize > 0 ? formatBytes(pkg.installSize) : chalk.gray('N/A')],
    [chalk.gray('Bundle size'), pkg.bundleSize > 0 ? sizeColor(pkg.bundleSize)(formatBytes(pkg.bundleSize)) : chalk.gray('N/A')],
    [chalk.gray('Gzipped'), pkg.gzipSize > 0 ? sizeColor(pkg.gzipSize)(formatBytes(pkg.gzipSize)) : chalk.gray('N/A')],
    [chalk.gray('Dependencies'), String(pkg.dependencyCount)],
  );

  console.log(table.toString());
  console.log('');
}

export function printCompareTable(packages: PackageSize[]): void {
  console.log('');

  const table = new Table({
    head: ['', ...packages.map((p) => chalk.bold(p.name))],
    style: { head: ['cyan'] },
  });

  table.push(
    ['Version', ...packages.map((p) => p.version)],
    ['Install', ...packages.map((p) => p.installSize > 0 ? formatBytes(p.installSize) : 'N/A')],
    ['Bundle', ...packages.map((p) => p.bundleSize > 0 ? sizeColor(p.bundleSize)(formatBytes(p.bundleSize)) : 'N/A')],
    ['Gzip', ...packages.map((p) => p.gzipSize > 0 ? sizeColor(p.gzipSize)(formatBytes(p.gzipSize)) : 'N/A')],
    ['Deps', ...packages.map((p) => String(p.dependencyCount))],
  );

  console.log(table.toString());

  // Highlight the smallest
  if (packages.length > 1) {
    const withGzip = packages.filter((p) => p.gzipSize > 0);
    if (withGzip.length > 1) {
      const smallest = withGzip.reduce((a, b) => a.gzipSize < b.gzipSize ? a : b);
      console.log('');
      console.log(chalk.green(`  Smallest: ${smallest.name} (${formatBytes(smallest.gzipSize)} gzipped)`));
    }
  }

  console.log('');
}

export function printTree(name: string, depSizes: { name: string; size: number }[]): void {
  console.log('');
  console.log(chalk.bold(`  Dependency weight tree: ${name}`));
  console.log('');

  if (depSizes.length === 0) {
    console.log(chalk.gray('  No dependencies'));
    console.log('');
    return;
  }

  const maxSize = depSizes[0]?.size || 1;

  for (let i = 0; i < depSizes.length; i++) {
    const dep = depSizes[i];
    const isLast = i === depSizes.length - 1;
    const prefix = isLast ? '  `-- ' : '  |-- ';
    const barWidth = Math.max(1, Math.round((dep.size / maxSize) * 20));
    const bar = '\u2588'.repeat(barWidth);
    const sizeStr = dep.size > 0 ? formatBytes(dep.size) : 'unknown';
    const colorFn = sizeColor(dep.size);

    console.log(`${prefix}${dep.name} ${colorFn(bar)} ${chalk.gray(sizeStr)}`);
  }

  console.log('');
}

export function printHistory(name: string, versions: VersionSize[]): void {
  console.log('');
  console.log(chalk.bold(`  Size history: ${name}`));
  console.log('');

  if (versions.length === 0) {
    console.log(chalk.gray('  No version data available'));
    console.log('');
    return;
  }

  const table = new Table({
    head: ['Version', 'Bundle', 'Gzip'],
    style: { head: ['cyan'] },
  });

  for (const v of versions) {
    table.push([
      v.version,
      v.bundleSize > 0 ? sizeColor(v.bundleSize)(formatBytes(v.bundleSize)) : 'N/A',
      v.gzipSize > 0 ? sizeColor(v.gzipSize)(formatBytes(v.gzipSize)) : 'N/A',
    ]);
  }

  console.log(table.toString());

  // Show trend
  const withData = versions.filter((v) => v.gzipSize > 0);
  if (withData.length >= 2) {
    const first = withData[0].gzipSize;
    const last = withData[withData.length - 1].gzipSize;
    const diff = last - first;
    const pct = ((diff / first) * 100).toFixed(1);
    const trend = diff > 0
      ? chalk.red(`+${formatBytes(diff)} (+${pct}%)`)
      : diff < 0
        ? chalk.green(`${formatBytes(diff)} (${pct}%)`)
        : chalk.gray('No change');

    console.log('');
    console.log(`  Trend: ${trend} from ${withData[0].version} to ${withData[withData.length - 1].version}`);
  }

  console.log('');
}

export function printLocalAnalysis(projectName: string, totalSize: number, deps: PackageSize[]): void {
  console.log('');
  console.log(chalk.bold(`  Project: ${projectName}`));
  console.log(chalk.gray(`  ${deps.length} dependencies analyzed`));
  console.log(`  Total gzipped weight: ${sizeColor(totalSize)(formatBytes(totalSize))}`);
  console.log('');

  if (deps.length === 0) return;

  const table = new Table({
    head: ['Package', 'Bundle', 'Gzip', 'Deps'],
    style: { head: ['cyan'] },
  });

  for (const dep of deps.slice(0, 20)) {
    table.push([
      dep.name,
      dep.bundleSize > 0 ? formatBytes(dep.bundleSize) : 'N/A',
      dep.gzipSize > 0 ? sizeColor(dep.gzipSize)(formatBytes(dep.gzipSize)) : 'N/A',
      String(dep.dependencyCount),
    ]);
  }

  console.log(table.toString());

  if (deps.length > 20) {
    console.log(chalk.gray(`  ... and ${deps.length - 20} more`));
  }

  console.log('');
}

export function printAlternatives(
  original: PackageSize,
  alternatives: (PackageSize & { reason: string })[],
): void {
  console.log('');
  console.log(chalk.bold(`  Lighter alternatives to ${original.name}`));
  console.log(chalk.gray(`  Current: ${formatBytes(original.gzipSize)} gzipped`));
  console.log('');

  if (alternatives.length === 0) {
    console.log(chalk.gray('  No alternatives found with size data'));
    console.log('');
    return;
  }

  const table = new Table({
    head: ['Package', 'Gzip', 'Savings', 'Why'],
    style: { head: ['cyan'] },
  });

  for (const alt of alternatives) {
    const savings = original.gzipSize - alt.gzipSize;
    const savingsPct = original.gzipSize > 0 ? ((savings / original.gzipSize) * 100).toFixed(0) : '0';
    const savingsStr = savings > 0
      ? chalk.green(`-${formatBytes(savings)} (${savingsPct}%)`)
      : chalk.red(`+${formatBytes(Math.abs(savings))}`);

    table.push([
      chalk.bold(alt.name),
      alt.gzipSize > 0 ? sizeColor(alt.gzipSize)(formatBytes(alt.gzipSize)) : 'N/A',
      savingsStr,
      alt.reason,
    ]);
  }

  console.log(table.toString());
  console.log('');
}

export function printBudgetCheck(
  budget: number,
  currentSize: number,
  pkg: PackageSize | null,
): void {
  console.log('');

  if (pkg) {
    const newTotal = currentSize + pkg.gzipSize;
    const withinBudget = newTotal <= budget;

    console.log(chalk.bold(`  Budget check: +${pkg.name}`));
    console.log('');
    console.log(`  Budget:        ${formatBytes(budget)}`);
    console.log(`  Current:       ${formatBytes(currentSize)}`);
    console.log(`  + ${pkg.name}: ${formatBytes(pkg.gzipSize)}`);
    console.log(`  New total:     ${sizeColor(newTotal)(formatBytes(newTotal))}`);
    console.log('');

    if (withinBudget) {
      const remaining = budget - newTotal;
      console.log(chalk.green(`  PASS - ${formatBytes(remaining)} remaining`));
    } else {
      const over = newTotal - budget;
      console.log(chalk.red(`  FAIL - ${formatBytes(over)} over budget`));
    }
  } else {
    console.log(chalk.bold('  Budget'));
    console.log('');
    console.log(`  Limit:   ${formatBytes(budget)}`);
    console.log(`  Current: ${formatBytes(currentSize)}`);

    if (currentSize <= budget) {
      console.log(chalk.green(`  PASS - ${formatBytes(budget - currentSize)} remaining`));
    } else {
      console.log(chalk.red(`  FAIL - ${formatBytes(currentSize - budget)} over budget`));
    }
  }

  console.log('');
}
