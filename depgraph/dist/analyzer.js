"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.findOutdated = findOutdated;
exports.findCircularDeps = findCircularDeps;
exports.formatCircularReport = formatCircularReport;
exports.findDuplicates = findDuplicates;
exports.formatDuplicateReport = formatDuplicateReport;
exports.summarizeLicenses = summarizeLicenses;
exports.formatLicenseReport = formatLicenseReport;
exports.countNodes = countNodes;
exports.totalSize = totalSize;
exports.formatStats = formatStats;
exports.diffPackageJsons = diffPackageJsons;
exports.formatDiffReport = formatDiffReport;
const chalk_1 = __importDefault(require("chalk"));
const registry_1 = require("./registry");
// ── Outdated detection ──────────────────────────────────────────────
async function findOutdated(root) {
    const outdated = new Map();
    const allDeps = collectAllDeps(root);
    const batchSize = 10;
    const entries = [...allDeps.entries()];
    for (let i = 0; i < entries.length; i += batchSize) {
        const batch = entries.slice(i, i + batchSize);
        await Promise.all(batch.map(async ([name, currentVersion]) => {
            const latest = await (0, registry_1.getLatestVersion)(name);
            if (latest && latest !== currentVersion) {
                outdated.set(name, latest);
            }
        }));
    }
    return outdated;
}
function collectAllDeps(node, map = new Map()) {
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
function findCircularDeps(root) {
    const circulars = [];
    walkForCircular(root, [], circulars);
    return circulars;
}
function walkForCircular(node, path, results) {
    if (node.isCircular) {
        results.push({ path: [...path, node.name] });
        return;
    }
    for (const child of node.dependencies) {
        walkForCircular(child, [...path, node.name], results);
    }
}
function formatCircularReport(circulars, useColor = true) {
    if (circulars.length === 0) {
        return useColor
            ? chalk_1.default.green('\n  No circular dependencies detected.')
            : '\n  No circular dependencies detected.';
    }
    const lines = [];
    const header = `\n  Found ${circulars.length} circular dependency chain(s):\n`;
    lines.push(useColor ? chalk_1.default.red.bold(header) : header);
    for (const c of circulars) {
        const chain = c.path.join(' -> ');
        lines.push(useColor ? `  ${chalk_1.default.yellow('\u26A0')} ${chalk_1.default.red(chain)}` : `  ! ${chain}`);
    }
    return lines.join('\n');
}
function findDuplicates(root) {
    const versionMap = new Map();
    collectVersions(root, versionMap);
    const duplicates = [];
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
function collectVersions(node, map) {
    if (node.resolvedVersion) {
        if (!map.has(node.name)) {
            map.set(node.name, new Set());
        }
        map.get(node.name).add(node.resolvedVersion);
    }
    for (const child of node.dependencies) {
        if (!child.isCircular) {
            collectVersions(child, map);
        }
    }
}
function formatDuplicateReport(duplicates, useColor = true) {
    if (duplicates.length === 0) {
        return useColor
            ? chalk_1.default.green('\n  No duplicate dependencies found.')
            : '\n  No duplicate dependencies found.';
    }
    const lines = [];
    const header = `\n  Found ${duplicates.length} duplicate package(s):\n`;
    lines.push(useColor ? chalk_1.default.yellow.bold(header) : header);
    for (const d of duplicates) {
        const versions = d.versions.join(', ');
        if (useColor) {
            lines.push(`  ${chalk_1.default.red(d.name)} ${chalk_1.default.gray(`(${d.count} versions: ${versions})`)}`);
        }
        else {
            lines.push(`  ${d.name} (${d.count} versions: ${versions})`);
        }
    }
    return lines.join('\n');
}
function summarizeLicenses(root) {
    const licMap = new Map();
    collectLicenses(root, licMap);
    const summaries = [];
    for (const [license, packages] of licMap) {
        summaries.push({ license, packages: packages.sort() });
    }
    return summaries.sort((a, b) => b.packages.length - a.packages.length);
}
function collectLicenses(node, map) {
    if (node.license) {
        const lic = node.license;
        if (!map.has(lic)) {
            map.set(lic, []);
        }
        map.get(lic).push(node.name);
    }
    for (const child of node.dependencies) {
        if (!child.isCircular) {
            collectLicenses(child, map);
        }
    }
}
function formatLicenseReport(summaries, useColor = true) {
    const lines = [];
    const header = `\n  License Summary (${summaries.length} unique license(s)):\n`;
    lines.push(useColor ? chalk_1.default.bold(header) : header);
    const permissive = ['MIT', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', '0BSD', 'Unlicense', 'CC0-1.0'];
    for (const s of summaries) {
        const isOk = permissive.some((l) => s.license.toUpperCase().includes(l.toUpperCase()));
        const icon = isOk ? (useColor ? chalk_1.default.green('\u2713') : '+') : useColor ? chalk_1.default.red('\u2717') : 'x';
        const licLabel = useColor
            ? isOk
                ? chalk_1.default.green(s.license)
                : chalk_1.default.red(s.license)
            : s.license;
        lines.push(`  ${icon} ${licLabel} ${chalk_1.default.gray(`(${s.packages.length} packages)`)}`);
        for (const pkg of s.packages.slice(0, 10)) {
            lines.push(useColor ? `      ${chalk_1.default.gray(pkg)}` : `      ${pkg}`);
        }
        if (s.packages.length > 10) {
            lines.push(useColor ? `      ${chalk_1.default.gray(`... and ${s.packages.length - 10} more`)}` : `      ... and ${s.packages.length - 10} more`);
        }
    }
    return lines.join('\n');
}
// ── Stats ───────────────────────────────────────────────────────────
function countNodes(node) {
    let count = 1;
    for (const child of node.dependencies) {
        if (!child.isCircular) {
            count += countNodes(child);
        }
    }
    return count;
}
function totalSize(node) {
    let size = node.size || 0;
    for (const child of node.dependencies) {
        if (!child.isCircular) {
            size += totalSize(child);
        }
    }
    return size;
}
function formatStats(root, useColor = true) {
    const total = countNodes(root) - 1; // exclude root
    const directDeps = root.dependencies.filter((d) => !d.isDev).length;
    const devDeps = root.dependencies.filter((d) => d.isDev).length;
    const size = totalSize(root);
    const lines = [];
    lines.push('');
    lines.push(useColor ? chalk_1.default.bold('  Summary:') : '  Summary:');
    lines.push(`  Direct dependencies: ${useColor ? chalk_1.default.cyan(String(directDeps)) : directDeps}`);
    if (devDeps > 0) {
        lines.push(`  Dev dependencies: ${useColor ? chalk_1.default.cyan(String(devDeps)) : devDeps}`);
    }
    lines.push(`  Total packages: ${useColor ? chalk_1.default.cyan(String(total)) : total}`);
    if (size > 0) {
        lines.push(`  Total size: ${useColor ? chalk_1.default.magenta((0, registry_1.formatSize)(size)) : (0, registry_1.formatSize)(size)}`);
    }
    return lines.join('\n');
}
function diffPackageJsons(pkg1, pkg2) {
    const result = { added: [], removed: [], changed: [] };
    for (const [name, version] of Object.entries(pkg2)) {
        if (!(name in pkg1)) {
            result.added.push({ name, version });
        }
        else if (pkg1[name] !== version) {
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
function formatDiffReport(diff, useColor = true) {
    const lines = [];
    if (diff.added.length === 0 && diff.removed.length === 0 && diff.changed.length === 0) {
        return useColor ? chalk_1.default.green('\n  No differences found.') : '\n  No differences found.';
    }
    if (diff.added.length > 0) {
        lines.push(useColor ? chalk_1.default.green.bold('\n  Added:') : '\n  Added:');
        for (const d of diff.added) {
            lines.push(useColor ? `  ${chalk_1.default.green('+')} ${d.name}@${d.version}` : `  + ${d.name}@${d.version}`);
        }
    }
    if (diff.removed.length > 0) {
        lines.push(useColor ? chalk_1.default.red.bold('\n  Removed:') : '\n  Removed:');
        for (const d of diff.removed) {
            lines.push(useColor ? `  ${chalk_1.default.red('-')} ${d.name}@${d.version}` : `  - ${d.name}@${d.version}`);
        }
    }
    if (diff.changed.length > 0) {
        lines.push(useColor ? chalk_1.default.yellow.bold('\n  Changed:') : '\n  Changed:');
        for (const d of diff.changed) {
            if (useColor) {
                lines.push(`  ${chalk_1.default.yellow('~')} ${d.name} ${chalk_1.default.red(d.from)} ${chalk_1.default.gray('->')} ${chalk_1.default.green(d.to)}`);
            }
            else {
                lines.push(`  ~ ${d.name} ${d.from} -> ${d.to}`);
            }
        }
    }
    return lines.join('\n');
}
//# sourceMappingURL=analyzer.js.map