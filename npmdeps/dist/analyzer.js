"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatBytes = formatBytes;
exports.buildDepTree = buildDepTree;
exports.analyzePackage = analyzePackage;
exports.comparePackages = comparePackages;
exports.auditPackage = auditPackage;
exports.analyzeSize = analyzeSize;
exports.analyzeLicenses = analyzeLicenses;
exports.findAlternatives = findAlternatives;
exports.batchCheck = batchCheck;
exports.formatNumber = formatNumber;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const registry_1 = require("./registry");
// ── Helpers ─────────────────────────────────────────────────────────
function formatBytes(bytes) {
    if (bytes === 0)
        return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    const val = bytes / Math.pow(1024, i);
    return `${val.toFixed(i > 0 ? 1 : 0)} ${units[Math.min(i, units.length - 1)]}`;
}
function formatNumber(n) {
    if (n >= 1000000)
        return `${(n / 1000000).toFixed(1)}M`;
    if (n >= 1000)
        return `${(n / 1000).toFixed(1)}K`;
    return String(n);
}
function getRepoUrl(info) {
    const repo = info.repository;
    if (!repo)
        return '';
    if (typeof repo === 'string')
        return repo;
    return repo.url || '';
}
function countDeps(node) {
    const seen = new Set();
    function walk(n) {
        const key = `${n.name}@${n.version}`;
        if (seen.has(key))
            return;
        seen.add(key);
        for (const child of n.dependencies)
            walk(child);
    }
    walk(node);
    return seen.size - 1; // exclude root
}
function totalSize(node) {
    const seen = new Set();
    let total = 0;
    function walk(n) {
        const key = `${n.name}@${n.version}`;
        if (seen.has(key))
            return;
        seen.add(key);
        total += n.size || 0;
        for (const child of n.dependencies)
            walk(child);
    }
    walk(node);
    return total;
}
function collectPackages(node) {
    const seen = new Map();
    function walk(n) {
        const key = `${n.name}@${n.version}`;
        if (seen.has(key))
            return;
        seen.set(key, { name: n.name, version: n.version, size: n.size || 0 });
        for (const child of n.dependencies)
            walk(child);
    }
    walk(node);
    return Array.from(seen.values());
}
// ── Build dependency tree ───────────────────────────────────────────
const MAX_DEPTH = 6;
async function buildDepTree(name, version, depth = 0, visited = new Set()) {
    const key = `${name}@${version || 'latest'}`;
    if (depth >= MAX_DEPTH || visited.has(key)) {
        return {
            name,
            version: version || '...',
            dependencies: [],
            depth,
            circular: visited.has(key),
        };
    }
    visited.add(key);
    let pkg;
    try {
        pkg = await (0, registry_1.getPackageVersion)(name, version);
    }
    catch {
        return { name, version: version || '???', dependencies: [], depth };
    }
    const deps = pkg.dependencies || {};
    const children = [];
    // Process deps in batches of 6 to avoid overwhelming the registry
    const entries = Object.entries(deps);
    for (let i = 0; i < entries.length; i += 6) {
        const batch = entries.slice(i, i + 6);
        const results = await Promise.all(batch.map(([depName, depRange]) => buildDepTree(depName, depRange, depth + 1, new Set(visited))));
        children.push(...results);
    }
    return {
        name,
        version: pkg.version,
        license: pkg.license || undefined,
        size: pkg.dist?.unpackedSize,
        dependencies: children,
        depth,
    };
}
// ── Analyze a single package ────────────────────────────────────────
async function analyzePackage(name) {
    process.stderr.write(`  Fetching ${name}...\n`);
    const info = await (0, registry_1.getPackageInfo)(name);
    const latest = info['dist-tags']?.latest || Object.keys(info.versions).pop();
    const pkg = info.versions[latest];
    // Parallel fetches
    const [weeklyDl, monthlyDl, depTree] = await Promise.all([
        (0, registry_1.getDownloads)(name, 'last-week'),
        (0, registry_1.getDownloads)(name, 'last-month'),
        buildDepTree(name, latest),
    ]);
    const repoUrl = getRepoUrl(info);
    let stars = 0;
    if (repoUrl.includes('github.com')) {
        stars = await (0, registry_1.getGitHubStars)(repoUrl);
    }
    const lastPublish = info.time?.[latest] || undefined;
    return {
        name,
        version: latest,
        description: pkg?.description || info.description,
        license: pkg?.license || info.license,
        homepage: pkg?.homepage || info.homepage,
        repository: repoUrl,
        lastPublish,
        weeklyDownloads: weeklyDl.downloads,
        monthlyDownloads: monthlyDl.downloads,
        stars,
        maintainers: (info.maintainers || []).map((m) => m.name),
        keywords: pkg?.keywords || info.keywords || [],
        unpackedSize: pkg?.dist?.unpackedSize || 0,
        fileCount: pkg?.dist?.fileCount || 0,
        depCount: countDeps(depTree),
        depTree,
    };
}
// ── Compare packages ────────────────────────────────────────────────
async function comparePackages(names) {
    const packages = await Promise.all(names.map((n) => analyzePackage(n)));
    return { packages };
}
// ── Security audit ──────────────────────────────────────────────────
async function auditPackage(name) {
    process.stderr.write(`  Auditing ${name}...\n`);
    const info = await (0, registry_1.getPackageInfo)(name);
    const latest = info['dist-tags']?.latest || Object.keys(info.versions).pop();
    const depTree = await buildDepTree(name, latest);
    // Get vulns for root package
    const rootVulns = await (0, registry_1.getVulnerabilities)(name, latest);
    // Get vulns for all deps
    const allPkgs = collectPackages(depTree);
    const depVulns = [];
    // Check deps in batches
    for (let i = 0; i < allPkgs.length; i += 5) {
        const batch = allPkgs.slice(i, i + 5);
        const results = await Promise.all(batch.map(async (p) => {
            if (p.name === name)
                return [];
            const vulns = await (0, registry_1.getVulnerabilities)(p.name, p.version);
            return vulns.map((v) => ({
                packageName: p.name,
                version: p.version,
                id: v.id,
                summary: v.summary || v.details?.slice(0, 120) || 'No description',
                severity: extractSeverity(v),
            }));
        }));
        for (const r of results)
            depVulns.push(...r);
    }
    const vulnerabilities = rootVulns.map((v) => ({
        id: v.id,
        summary: v.summary || v.details?.slice(0, 120) || 'No description',
        severity: extractSeverity(v),
        fixedIn: extractFixedVersion(v),
        url: v.references?.[0]?.url,
    }));
    const allVulns = [...vulnerabilities, ...depVulns];
    return {
        packageName: name,
        version: latest,
        vulnerabilities,
        depVulnerabilities: depVulns,
        totalCount: allVulns.length,
        criticalCount: allVulns.filter((v) => v.severity === 'CRITICAL').length,
        highCount: allVulns.filter((v) => v.severity === 'HIGH').length,
        moderateCount: allVulns.filter((v) => v.severity === 'MODERATE' || v.severity === 'MEDIUM').length,
        lowCount: allVulns.filter((v) => v.severity === 'LOW').length,
    };
}
function extractSeverity(v) {
    if (v.severity && v.severity.length > 0) {
        const score = parseFloat(v.severity[0].score || '0');
        if (score >= 9.0)
            return 'CRITICAL';
        if (score >= 7.0)
            return 'HIGH';
        if (score >= 4.0)
            return 'MODERATE';
        return 'LOW';
    }
    // Check database_specific severity if available
    const details = v.database_specific;
    if (details?.severity)
        return details.severity.toUpperCase();
    return 'MODERATE';
}
function extractFixedVersion(v) {
    if (!v.affected)
        return undefined;
    for (const a of v.affected) {
        for (const r of a.ranges || []) {
            for (const event of r.events) {
                if (event.fixed)
                    return event.fixed;
            }
        }
    }
    return undefined;
}
// ── Size analysis ───────────────────────────────────────────────────
async function analyzeSize(name) {
    process.stderr.write(`  Analyzing size of ${name}...\n`);
    const info = await (0, registry_1.getPackageInfo)(name);
    const latest = info['dist-tags']?.latest || Object.keys(info.versions).pop();
    const pkg = info.versions[latest];
    const depTree = await buildDepTree(name, latest);
    const allPkgs = collectPackages(depTree);
    const sorted = allPkgs.filter((p) => p.name !== name).sort((a, b) => b.size - a.size);
    return {
        name,
        version: latest,
        selfSize: pkg?.dist?.unpackedSize || 0,
        selfFileCount: pkg?.dist?.fileCount || 0,
        totalInstallSize: totalSize(depTree),
        totalPackages: allPkgs.length,
        largest: sorted.slice(0, 15),
    };
}
// ── License analysis ────────────────────────────────────────────────
const GPL_LICENSES = ['GPL-2.0', 'GPL-3.0', 'AGPL-3.0', 'GPL-2.0-only', 'GPL-3.0-only', 'AGPL-3.0-only', 'GPL-2.0-or-later', 'GPL-3.0-or-later', 'AGPL-3.0-or-later'];
const COPYLEFT_LICENSES = [...GPL_LICENSES, 'LGPL-2.0', 'LGPL-2.1', 'LGPL-3.0', 'MPL-2.0', 'EUPL-1.1', 'EUPL-1.2', 'CPAL-1.0', 'OSL-3.0'];
const PERMISSIVE_LICENSES = ['MIT', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', '0BSD', 'Unlicense', 'CC0-1.0', 'WTFPL'];
async function analyzeLicenses(name) {
    process.stderr.write(`  Checking licenses for ${name}...\n`);
    const depTree = await buildDepTree(name);
    const allPkgs = collectPackages(depTree);
    const rootLicense = depTree.license || 'Unknown';
    const dependencies = [];
    const summary = {};
    const issues = [];
    for (const p of allPkgs) {
        if (p.name === name)
            continue;
        let license = 'Unknown';
        try {
            const pkgInfo = await (0, registry_1.getPackageInfo)(p.name);
            const ver = pkgInfo.versions[p.version];
            license = ver?.license || pkgInfo.license || 'Unknown';
        }
        catch { /* ignore */ }
        // Normalize license
        if (typeof license === 'object') {
            license = license.type || JSON.stringify(license);
        }
        summary[license] = (summary[license] || 0) + 1;
        let risk = 'ok';
        let reason;
        if (GPL_LICENSES.some((g) => license.toUpperCase().includes(g.toUpperCase()))) {
            risk = 'danger';
            reason = `GPL license (${license}) is incompatible with most commercial/MIT projects`;
            issues.push(`${p.name}@${p.version}: ${reason}`);
        }
        else if (COPYLEFT_LICENSES.some((c) => license.toUpperCase().includes(c.toUpperCase()))) {
            risk = 'warning';
            reason = `Copyleft license (${license}) may have restrictions`;
        }
        else if (license === 'Unknown' || license === 'UNLICENSED') {
            risk = 'warning';
            reason = 'Unknown or unlicensed — review manually';
        }
        dependencies.push({ name: p.name, version: p.version, license, risk, reason });
    }
    return { name, version: depTree.version, license: rootLicense, dependencies, summary, issues };
}
// ── Alternative suggestions ─────────────────────────────────────────
async function findAlternatives(name) {
    process.stderr.write(`  Finding alternatives to ${name}...\n`);
    // Get the original package info for keywords
    const info = await (0, registry_1.getPackageInfo)(name);
    const latest = info['dist-tags']?.latest || Object.keys(info.versions).pop();
    const pkg = info.versions[latest];
    const keywords = pkg?.keywords || info.keywords || [];
    const description = pkg?.description || info.description || '';
    // Build search queries from keywords and description
    const searchTerms = new Set();
    for (const kw of keywords.slice(0, 3))
        searchTerms.add(kw);
    // Extract key words from description
    const descWords = description
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, '')
        .split(/\s+/)
        .filter((w) => w.length > 3 && !['that', 'this', 'with', 'from', 'your', 'have', 'been', 'will', 'more', 'also', 'very', 'just'].includes(w));
    for (const w of descWords.slice(0, 2))
        searchTerms.add(w);
    if (searchTerms.size === 0)
        searchTerms.add(name);
    const query = Array.from(searchTerms).join(' ');
    const results = await (0, registry_1.searchPackages)(query, 20);
    const alternatives = [];
    for (const obj of results.objects) {
        const pkgName = obj.package.name;
        if (pkgName === name)
            continue;
        let altDownloads;
        try {
            const dl = await (0, registry_1.getDownloads)(pkgName, 'last-week');
            altDownloads = dl.downloads;
        }
        catch {
            altDownloads = 0;
        }
        let stars = 0;
        if (obj.package.links?.repository?.includes('github.com')) {
            stars = await (0, registry_1.getGitHubStars)(obj.package.links.repository);
        }
        let license;
        try {
            const altInfo = await (0, registry_1.getPackageInfo)(pkgName);
            const altLatest = altInfo['dist-tags']?.latest;
            if (altLatest) {
                license = altInfo.versions[altLatest]?.license || altInfo.license;
            }
        }
        catch { /* ignore */ }
        alternatives.push({
            name: pkgName,
            version: obj.package.version,
            description: obj.package.description || '',
            weeklyDownloads: altDownloads,
            score: obj.score.final,
            stars,
            license: typeof license === 'string' ? license : undefined,
            lastPublish: obj.package.date,
        });
    }
    // Sort by score descending
    alternatives.sort((a, b) => b.score - a.score);
    return alternatives.slice(0, 10);
}
// ── Batch check (package.json) ──────────────────────────────────────
async function batchCheck(pkgJsonPath) {
    const absPath = path.resolve(pkgJsonPath);
    if (!fs.existsSync(absPath)) {
        throw new Error(`File not found: ${absPath}`);
    }
    const pkg = JSON.parse(fs.readFileSync(absPath, 'utf-8'));
    const allDeps = {
        ...(pkg.dependencies || {}),
        ...(pkg.devDependencies || {}),
    };
    process.stderr.write(`  Checking ${Object.keys(allDeps).length} dependencies...\n`);
    const results = [];
    const entries = Object.entries(allDeps);
    for (let i = 0; i < entries.length; i += 6) {
        const batch = entries.slice(i, i + 6);
        const batchResults = await Promise.all(batch.map(async ([depName, depRange]) => {
            try {
                const info = await (0, registry_1.getPackageInfo)(depName);
                const latest = info['dist-tags']?.latest || Object.keys(info.versions).pop();
                const ver = info.versions[latest];
                const [dl, vulns] = await Promise.all([
                    (0, registry_1.getDownloads)(depName, 'last-week'),
                    (0, registry_1.getVulnerabilities)(depName, latest),
                ]);
                const depCount = Object.keys(ver?.dependencies || {}).length;
                return {
                    name: depName,
                    version: latest,
                    license: ver?.license || info.license || undefined,
                    weeklyDownloads: dl.downloads,
                    unpackedSize: ver?.dist?.unpackedSize || 0,
                    depCount,
                    lastPublish: info.time?.[latest] || undefined,
                    vulnerabilities: vulns.length,
                };
            }
            catch {
                return {
                    name: depName,
                    version: depRange,
                    weeklyDownloads: 0,
                    unpackedSize: 0,
                    depCount: 0,
                    vulnerabilities: 0,
                };
            }
        }));
        results.push(...batchResults);
    }
    return results.sort((a, b) => a.name.localeCompare(b.name));
}
//# sourceMappingURL=analyzer.js.map