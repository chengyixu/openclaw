"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatBytes = formatBytes;
exports.parseBytes = parseBytes;
exports.printPackageSize = printPackageSize;
exports.printCompareTable = printCompareTable;
exports.printTree = printTree;
exports.printHistory = printHistory;
exports.printLocalAnalysis = printLocalAnalysis;
exports.printAlternatives = printAlternatives;
exports.printBudgetCheck = printBudgetCheck;
const chalk_1 = __importDefault(require("chalk"));
const cli_table3_1 = __importDefault(require("cli-table3"));
function formatBytes(bytes) {
    if (bytes === 0)
        return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    const val = bytes / Math.pow(1024, i);
    return `${val.toFixed(val < 10 ? 2 : 1)} ${units[i]}`;
}
function parseBytes(input) {
    const match = input.match(/^([\d.]+)\s*(b|kb|mb|gb)$/i);
    if (!match)
        throw new Error(`Invalid size format: "${input}". Use format like 500kb, 1mb, etc.`);
    const val = parseFloat(match[1]);
    const unit = match[2].toLowerCase();
    const multipliers = { b: 1, kb: 1024, mb: 1024 * 1024, gb: 1024 * 1024 * 1024 };
    return Math.round(val * multipliers[unit]);
}
function sizeColor(bytes) {
    if (bytes < 10 * 1024)
        return chalk_1.default.green;
    if (bytes < 50 * 1024)
        return chalk_1.default.yellow;
    return chalk_1.default.red;
}
function printPackageSize(pkg) {
    console.log('');
    console.log(chalk_1.default.bold(`  ${pkg.name}`) + chalk_1.default.gray(`@${pkg.version}`));
    console.log('');
    const table = new cli_table3_1.default({
        chars: { top: '', 'top-mid': '', 'top-left': '', 'top-right': '', bottom: '', 'bottom-mid': '', 'bottom-left': '', 'bottom-right': '', left: '  ', 'left-mid': '', mid: '', 'mid-mid': '', right: '', 'right-mid': '', middle: '  ' },
        style: { 'padding-left': 0, 'padding-right': 0 },
    });
    table.push([chalk_1.default.gray('Install size'), pkg.installSize > 0 ? formatBytes(pkg.installSize) : chalk_1.default.gray('N/A')], [chalk_1.default.gray('Bundle size'), pkg.bundleSize > 0 ? sizeColor(pkg.bundleSize)(formatBytes(pkg.bundleSize)) : chalk_1.default.gray('N/A')], [chalk_1.default.gray('Gzipped'), pkg.gzipSize > 0 ? sizeColor(pkg.gzipSize)(formatBytes(pkg.gzipSize)) : chalk_1.default.gray('N/A')], [chalk_1.default.gray('Dependencies'), String(pkg.dependencyCount)]);
    console.log(table.toString());
    console.log('');
}
function printCompareTable(packages) {
    console.log('');
    const table = new cli_table3_1.default({
        head: ['', ...packages.map((p) => chalk_1.default.bold(p.name))],
        style: { head: ['cyan'] },
    });
    table.push(['Version', ...packages.map((p) => p.version)], ['Install', ...packages.map((p) => p.installSize > 0 ? formatBytes(p.installSize) : 'N/A')], ['Bundle', ...packages.map((p) => p.bundleSize > 0 ? sizeColor(p.bundleSize)(formatBytes(p.bundleSize)) : 'N/A')], ['Gzip', ...packages.map((p) => p.gzipSize > 0 ? sizeColor(p.gzipSize)(formatBytes(p.gzipSize)) : 'N/A')], ['Deps', ...packages.map((p) => String(p.dependencyCount))]);
    console.log(table.toString());
    // Highlight the smallest
    if (packages.length > 1) {
        const withGzip = packages.filter((p) => p.gzipSize > 0);
        if (withGzip.length > 1) {
            const smallest = withGzip.reduce((a, b) => a.gzipSize < b.gzipSize ? a : b);
            console.log('');
            console.log(chalk_1.default.green(`  Smallest: ${smallest.name} (${formatBytes(smallest.gzipSize)} gzipped)`));
        }
    }
    console.log('');
}
function printTree(name, depSizes) {
    console.log('');
    console.log(chalk_1.default.bold(`  Dependency weight tree: ${name}`));
    console.log('');
    if (depSizes.length === 0) {
        console.log(chalk_1.default.gray('  No dependencies'));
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
        console.log(`${prefix}${dep.name} ${colorFn(bar)} ${chalk_1.default.gray(sizeStr)}`);
    }
    console.log('');
}
function printHistory(name, versions) {
    console.log('');
    console.log(chalk_1.default.bold(`  Size history: ${name}`));
    console.log('');
    if (versions.length === 0) {
        console.log(chalk_1.default.gray('  No version data available'));
        console.log('');
        return;
    }
    const table = new cli_table3_1.default({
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
            ? chalk_1.default.red(`+${formatBytes(diff)} (+${pct}%)`)
            : diff < 0
                ? chalk_1.default.green(`${formatBytes(diff)} (${pct}%)`)
                : chalk_1.default.gray('No change');
        console.log('');
        console.log(`  Trend: ${trend} from ${withData[0].version} to ${withData[withData.length - 1].version}`);
    }
    console.log('');
}
function printLocalAnalysis(projectName, totalSize, deps) {
    console.log('');
    console.log(chalk_1.default.bold(`  Project: ${projectName}`));
    console.log(chalk_1.default.gray(`  ${deps.length} dependencies analyzed`));
    console.log(`  Total gzipped weight: ${sizeColor(totalSize)(formatBytes(totalSize))}`);
    console.log('');
    if (deps.length === 0)
        return;
    const table = new cli_table3_1.default({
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
        console.log(chalk_1.default.gray(`  ... and ${deps.length - 20} more`));
    }
    console.log('');
}
function printAlternatives(original, alternatives) {
    console.log('');
    console.log(chalk_1.default.bold(`  Lighter alternatives to ${original.name}`));
    console.log(chalk_1.default.gray(`  Current: ${formatBytes(original.gzipSize)} gzipped`));
    console.log('');
    if (alternatives.length === 0) {
        console.log(chalk_1.default.gray('  No alternatives found with size data'));
        console.log('');
        return;
    }
    const table = new cli_table3_1.default({
        head: ['Package', 'Gzip', 'Savings', 'Why'],
        style: { head: ['cyan'] },
    });
    for (const alt of alternatives) {
        const savings = original.gzipSize - alt.gzipSize;
        const savingsPct = original.gzipSize > 0 ? ((savings / original.gzipSize) * 100).toFixed(0) : '0';
        const savingsStr = savings > 0
            ? chalk_1.default.green(`-${formatBytes(savings)} (${savingsPct}%)`)
            : chalk_1.default.red(`+${formatBytes(Math.abs(savings))}`);
        table.push([
            chalk_1.default.bold(alt.name),
            alt.gzipSize > 0 ? sizeColor(alt.gzipSize)(formatBytes(alt.gzipSize)) : 'N/A',
            savingsStr,
            alt.reason,
        ]);
    }
    console.log(table.toString());
    console.log('');
}
function printBudgetCheck(budget, currentSize, pkg) {
    console.log('');
    if (pkg) {
        const newTotal = currentSize + pkg.gzipSize;
        const withinBudget = newTotal <= budget;
        console.log(chalk_1.default.bold(`  Budget check: +${pkg.name}`));
        console.log('');
        console.log(`  Budget:        ${formatBytes(budget)}`);
        console.log(`  Current:       ${formatBytes(currentSize)}`);
        console.log(`  + ${pkg.name}: ${formatBytes(pkg.gzipSize)}`);
        console.log(`  New total:     ${sizeColor(newTotal)(formatBytes(newTotal))}`);
        console.log('');
        if (withinBudget) {
            const remaining = budget - newTotal;
            console.log(chalk_1.default.green(`  PASS - ${formatBytes(remaining)} remaining`));
        }
        else {
            const over = newTotal - budget;
            console.log(chalk_1.default.red(`  FAIL - ${formatBytes(over)} over budget`));
        }
    }
    else {
        console.log(chalk_1.default.bold('  Budget'));
        console.log('');
        console.log(`  Limit:   ${formatBytes(budget)}`);
        console.log(`  Current: ${formatBytes(currentSize)}`);
        if (currentSize <= budget) {
            console.log(chalk_1.default.green(`  PASS - ${formatBytes(budget - currentSize)} remaining`));
        }
        else {
            console.log(chalk_1.default.red(`  FAIL - ${formatBytes(currentSize - budget)} over budget`));
        }
    }
    console.log('');
}
//# sourceMappingURL=format.js.map