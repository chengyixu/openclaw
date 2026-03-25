"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatPackageInfo = formatPackageInfo;
exports.formatCompare = formatCompare;
exports.formatAudit = formatAudit;
exports.formatSecurityReport = formatSecurityReport;
exports.formatSize = formatSize;
exports.formatLicenses = formatLicenses;
exports.formatAlternatives = formatAlternatives;
exports.formatBatch = formatBatch;
const analyzer_1 = require("./analyzer");
// ── ANSI Colors ─────────────────────────────────────────────────────
const c = {
    reset: '\x1b[0m',
    bold: '\x1b[1m',
    dim: '\x1b[2m',
    red: '\x1b[31m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    magenta: '\x1b[35m',
    cyan: '\x1b[36m',
    white: '\x1b[37m',
    gray: '\x1b[90m',
    brightRed: '\x1b[91m',
    brightGreen: '\x1b[92m',
    brightYellow: '\x1b[93m',
    brightCyan: '\x1b[96m',
};
function noColor(s) {
    return s.replace(/\x1b\[\d+m/g, '');
}
// ── Helper ──────────────────────────────────────────────────────────
function severityColor(sev) {
    switch (sev.toUpperCase()) {
        case 'CRITICAL': return c.brightRed;
        case 'HIGH': return c.red;
        case 'MODERATE':
        case 'MEDIUM': return c.yellow;
        case 'LOW': return c.cyan;
        default: return c.dim;
    }
}
function riskColor(risk) {
    switch (risk) {
        case 'danger': return c.red;
        case 'warning': return c.yellow;
        default: return c.green;
    }
}
function relativeTime(dateStr) {
    if (!dateStr)
        return 'unknown';
    const diff = Date.now() - new Date(dateStr).getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    if (days < 1)
        return 'today';
    if (days === 1)
        return '1 day ago';
    if (days < 30)
        return `${days} days ago`;
    if (days < 365)
        return `${Math.floor(days / 30)} months ago`;
    return `${Math.floor(days / 365)} year(s) ago`;
}
// ── Format: Package info (default command) ──────────────────────────
function formatPackageInfo(pkg, format) {
    if (format === 'json')
        return JSON.stringify(pkg, null, 2);
    if (format === 'markdown') {
        return [
            `# ${pkg.name} v${pkg.version}`,
            '',
            pkg.description ? `> ${pkg.description}` : '',
            '',
            '| Metric | Value |',
            '|--------|-------|',
            `| License | ${pkg.license || 'Unknown'} |`,
            `| Weekly Downloads | ${(0, analyzer_1.formatNumber)(pkg.weeklyDownloads)} |`,
            `| Monthly Downloads | ${(0, analyzer_1.formatNumber)(pkg.monthlyDownloads)} |`,
            `| GitHub Stars | ${(0, analyzer_1.formatNumber)(pkg.stars)} |`,
            `| Unpacked Size | ${(0, analyzer_1.formatBytes)(pkg.unpackedSize)} |`,
            `| Dependencies | ${pkg.depCount} |`,
            `| Last Published | ${relativeTime(pkg.lastPublish)} |`,
            `| Maintainers | ${pkg.maintainers.join(', ')} |`,
            '',
            '## Dependency Tree',
            '',
            '```',
            renderTreePlain(pkg.depTree),
            '```',
        ].filter(Boolean).join('\n');
    }
    // Table format (default)
    const lines = [];
    const w = 60;
    lines.push('');
    lines.push(`  ${c.bold}${c.cyan}${pkg.name}${c.reset} ${c.dim}v${pkg.version}${c.reset}`);
    if (pkg.description)
        lines.push(`  ${c.dim}${pkg.description}${c.reset}`);
    lines.push(`  ${c.gray}${'─'.repeat(w)}${c.reset}`);
    lines.push('');
    const rows = [
        ['License', pkg.license || 'Unknown'],
        ['Weekly Downloads', (0, analyzer_1.formatNumber)(pkg.weeklyDownloads)],
        ['Monthly Downloads', (0, analyzer_1.formatNumber)(pkg.monthlyDownloads)],
        ['GitHub Stars', pkg.stars > 0 ? (0, analyzer_1.formatNumber)(pkg.stars) : 'N/A'],
        ['Unpacked Size', (0, analyzer_1.formatBytes)(pkg.unpackedSize)],
        ['File Count', String(pkg.fileCount)],
        ['Dependencies', String(pkg.depCount)],
        ['Last Published', relativeTime(pkg.lastPublish)],
        ['Maintainers', pkg.maintainers.slice(0, 5).join(', ') + (pkg.maintainers.length > 5 ? ` +${pkg.maintainers.length - 5}` : '')],
        ['Homepage', pkg.homepage || 'N/A'],
    ];
    for (const [label, value] of rows) {
        lines.push(`  ${c.white}${label.padEnd(22)}${c.reset}${c.brightCyan}${value}${c.reset}`);
    }
    if (pkg.keywords.length > 0) {
        lines.push('');
        lines.push(`  ${c.dim}Keywords: ${pkg.keywords.slice(0, 8).join(', ')}${c.reset}`);
    }
    lines.push('');
    lines.push(`  ${c.bold}Dependency Tree${c.reset} ${c.dim}(${pkg.depCount} packages)${c.reset}`);
    lines.push(`  ${c.gray}${'─'.repeat(w)}${c.reset}`);
    lines.push(renderTreeColored(pkg.depTree, '  '));
    return lines.join('\n');
}
// ── Format: Compare ─────────────────────────────────────────────────
function formatCompare(result, format) {
    if (format === 'json')
        return JSON.stringify(result, null, 2);
    const pkgs = result.packages;
    if (format === 'markdown') {
        const headers = ['Metric', ...pkgs.map((p) => p.name)];
        const rows = [
            ['Version', ...pkgs.map((p) => p.version)],
            ['License', ...pkgs.map((p) => p.license || '?')],
            ['Weekly Downloads', ...pkgs.map((p) => (0, analyzer_1.formatNumber)(p.weeklyDownloads))],
            ['GitHub Stars', ...pkgs.map((p) => (0, analyzer_1.formatNumber)(p.stars))],
            ['Unpacked Size', ...pkgs.map((p) => (0, analyzer_1.formatBytes)(p.unpackedSize))],
            ['Dependencies', ...pkgs.map((p) => String(p.depCount))],
            ['Last Published', ...pkgs.map((p) => relativeTime(p.lastPublish))],
            ['Maintainers', ...pkgs.map((p) => String(p.maintainers.length))],
        ];
        const lines = [
            `# Package Comparison`,
            '',
            `| ${headers.join(' | ')} |`,
            `| ${headers.map(() => '---').join(' | ')} |`,
            ...rows.map((r) => `| ${r.join(' | ')} |`),
        ];
        return lines.join('\n');
    }
    // Table format
    const lines = [];
    const nameW = Math.max(22, ...pkgs.map((p) => p.name.length + 2));
    const colW = Math.max(18, ...pkgs.map((p) => p.name.length + 4));
    lines.push('');
    lines.push(`  ${c.bold}${c.cyan}Package Comparison${c.reset}`);
    lines.push(`  ${c.gray}${'─'.repeat(nameW + colW * pkgs.length)}${c.reset}`);
    // Header row
    lines.push(`  ${c.bold}${'Metric'.padEnd(nameW)}${pkgs.map((p) => p.name.padEnd(colW)).join('')}${c.reset}`);
    lines.push(`  ${c.gray}${'─'.repeat(nameW + colW * pkgs.length)}${c.reset}`);
    const metrics = [
        ['Version', (p) => p.version],
        ['License', (p) => p.license || '?'],
        ['Weekly Downloads', (p) => (0, analyzer_1.formatNumber)(p.weeklyDownloads)],
        ['Monthly Downloads', (p) => (0, analyzer_1.formatNumber)(p.monthlyDownloads)],
        ['GitHub Stars', (p) => p.stars > 0 ? (0, analyzer_1.formatNumber)(p.stars) : 'N/A'],
        ['Unpacked Size', (p) => (0, analyzer_1.formatBytes)(p.unpackedSize)],
        ['Dependencies', (p) => String(p.depCount)],
        ['Last Published', (p) => relativeTime(p.lastPublish)],
        ['Maintainers', (p) => String(p.maintainers.length)],
        ['File Count', (p) => String(p.fileCount)],
    ];
    // Find best values for highlighting
    const bestDownloads = Math.max(...pkgs.map((p) => p.weeklyDownloads));
    const bestStars = Math.max(...pkgs.map((p) => p.stars));
    const smallestSize = Math.min(...pkgs.map((p) => p.unpackedSize).filter((s) => s > 0));
    const fewestDeps = Math.min(...pkgs.map((p) => p.depCount));
    for (const [label, getter] of metrics) {
        let row = `  ${c.white}${label.padEnd(nameW)}${c.reset}`;
        for (const pkg of pkgs) {
            const val = getter(pkg);
            let color = c.reset;
            // Highlight best values
            if (label === 'Weekly Downloads' && pkg.weeklyDownloads === bestDownloads)
                color = c.green;
            else if (label === 'GitHub Stars' && pkg.stars === bestStars && pkg.stars > 0)
                color = c.green;
            else if (label === 'Unpacked Size' && pkg.unpackedSize === smallestSize)
                color = c.green;
            else if (label === 'Dependencies' && pkg.depCount === fewestDeps)
                color = c.green;
            row += `${color}${val.padEnd(colW)}${c.reset}`;
        }
        lines.push(row);
    }
    return lines.join('\n');
}
// ── Format: Audit ───────────────────────────────────────────────────
function formatAudit(report, format) {
    if (format === 'json')
        return JSON.stringify(report, null, 2);
    if (format === 'markdown') {
        const lines = [
            `# Security Audit: ${report.packageName} v${report.version}`,
            '',
            `| Severity | Count |`,
            `|----------|-------|`,
            `| Critical | ${report.criticalCount} |`,
            `| High | ${report.highCount} |`,
            `| Moderate | ${report.moderateCount} |`,
            `| Low | ${report.lowCount} |`,
            `| **Total** | **${report.totalCount}** |`,
        ];
        if (report.vulnerabilities.length > 0) {
            lines.push('', '## Direct Vulnerabilities', '');
            for (const v of report.vulnerabilities) {
                lines.push(`- **[${v.severity}]** ${v.id}: ${v.summary}${v.fixedIn ? ` (fix: >=${v.fixedIn})` : ''}`);
            }
        }
        if (report.depVulnerabilities.length > 0) {
            lines.push('', '## Dependency Vulnerabilities', '');
            for (const v of report.depVulnerabilities) {
                lines.push(`- **[${v.severity}]** ${v.packageName}@${v.version}: ${v.summary}`);
            }
        }
        return lines.join('\n');
    }
    // Table format
    const lines = [];
    lines.push('');
    lines.push(`  ${c.bold}${c.cyan}Security Audit: ${report.packageName}${c.reset} ${c.dim}v${report.version}${c.reset}`);
    lines.push(`  ${c.gray}${'─'.repeat(55)}${c.reset}`);
    if (report.totalCount === 0) {
        lines.push('');
        lines.push(`  ${c.green}${c.bold}No known vulnerabilities found!${c.reset}`);
        return lines.join('\n');
    }
    lines.push('');
    if (report.criticalCount > 0)
        lines.push(`  ${c.brightRed}${c.bold}  CRITICAL  ${report.criticalCount}${c.reset}`);
    if (report.highCount > 0)
        lines.push(`  ${c.red}${c.bold}  HIGH      ${report.highCount}${c.reset}`);
    if (report.moderateCount > 0)
        lines.push(`  ${c.yellow}${c.bold}  MODERATE  ${report.moderateCount}${c.reset}`);
    if (report.lowCount > 0)
        lines.push(`  ${c.cyan}${c.bold}  LOW       ${report.lowCount}${c.reset}`);
    lines.push('');
    lines.push(`  ${c.bold}Total: ${report.totalCount} vulnerabilities${c.reset}`);
    if (report.vulnerabilities.length > 0) {
        lines.push('');
        lines.push(`  ${c.bold}Direct Vulnerabilities:${c.reset}`);
        for (const v of report.vulnerabilities) {
            const sColor = severityColor(v.severity);
            const fixStr = v.fixedIn ? ` ${c.green}(fix: >=${v.fixedIn})${c.reset}` : '';
            lines.push(`    ${sColor}[${v.severity}]${c.reset} ${c.white}${v.id}${c.reset}: ${v.summary}${fixStr}`);
        }
    }
    if (report.depVulnerabilities.length > 0) {
        lines.push('');
        lines.push(`  ${c.bold}Dependency Vulnerabilities:${c.reset}`);
        for (const v of report.depVulnerabilities.slice(0, 20)) {
            const sColor = severityColor(v.severity);
            lines.push(`    ${sColor}[${v.severity}]${c.reset} ${c.dim}${v.packageName}@${v.version}${c.reset}: ${v.summary}`);
        }
        if (report.depVulnerabilities.length > 20) {
            lines.push(`    ${c.dim}... and ${report.depVulnerabilities.length - 20} more${c.reset}`);
        }
    }
    return lines.join('\n');
}
// ── Format: Full Security Report ────────────────────────────────────
function formatSecurityReport(report, format) {
    if (format === 'json')
        return JSON.stringify(report, null, 2);
    if (format === 'markdown') {
        const lines = [
            `# Security Report: ${report.packageName} v${report.version}`,
            '',
            `**Security Score: ${report.score.score}/100 (Grade: ${report.score.grade})**`,
            '',
            '## Scoring Factors',
            '',
            '| Factor | Score | Status |',
            '|--------|-------|--------|',
            ...report.score.factors.map((f) => `| ${f.name} | ${f.score}/${f.maxScore} | ${f.status} |`),
            '',
            '## Summary',
            '',
            `- Total dependencies: ${report.summary.totalDeps}`,
            `- Vulnerable deps: ${report.summary.vulnerableDeps}`,
            `- Total vulns: ${report.summary.totalVulns}`,
            '',
            '## Recommendations',
            '',
            ...report.recommendations.map((r) => `- ${r}`),
        ];
        return lines.join('\n');
    }
    // Table format
    const lines = [];
    const gradeColors = { A: c.green, B: c.brightGreen, C: c.yellow, D: c.red, F: c.brightRed };
    const gradeColor = gradeColors[report.score.grade] || c.white;
    lines.push('');
    lines.push(`  ${c.bold}${c.cyan}Security Report: ${report.packageName}${c.reset} ${c.dim}v${report.version}${c.reset}`);
    lines.push(`  ${c.gray}${'─'.repeat(55)}${c.reset}`);
    lines.push('');
    lines.push(`  ${c.bold}Security Score: ${gradeColor}${report.score.score}/100${c.reset}  ${c.bold}Grade: ${gradeColor}${report.score.grade}${c.reset}`);
    lines.push('');
    for (const f of report.score.factors) {
        const icon = f.status === 'pass' ? `${c.green}[PASS]` : f.status === 'warn' ? `${c.yellow}[WARN]` : `${c.red}[FAIL]`;
        lines.push(`  ${icon}${c.reset} ${c.white}${f.name.padEnd(28)}${c.reset}${c.dim}${f.score}/${f.maxScore}${c.reset}  ${c.dim}${f.description}${c.reset}`);
    }
    lines.push('');
    lines.push(`  ${c.bold}Summary${c.reset}`);
    lines.push(`  ${c.gray}${'─'.repeat(40)}${c.reset}`);
    lines.push(`  Total packages:     ${report.summary.totalDeps}`);
    lines.push(`  Vulnerable deps:    ${report.summary.vulnerableDeps}`);
    lines.push(`  Total vulns:        ${report.summary.totalVulns}`);
    if (report.summary.totalVulns > 0) {
        if (report.summary.critical > 0)
            lines.push(`    ${c.brightRed}Critical: ${report.summary.critical}${c.reset}`);
        if (report.summary.high > 0)
            lines.push(`    ${c.red}High: ${report.summary.high}${c.reset}`);
        if (report.summary.moderate > 0)
            lines.push(`    ${c.yellow}Moderate: ${report.summary.moderate}${c.reset}`);
        if (report.summary.low > 0)
            lines.push(`    ${c.cyan}Low: ${report.summary.low}${c.reset}`);
    }
    if (report.vulnerabilities.length > 0) {
        lines.push('');
        lines.push(`  ${c.bold}Vulnerabilities (${report.vulnerabilities.length})${c.reset}`);
        for (const v of report.vulnerabilities.slice(0, 15)) {
            const sColor = severityColor(v.severity);
            const directLabel = v.isDirect ? `${c.yellow}[direct]${c.reset}` : `${c.dim}[transitive]${c.reset}`;
            const fixStr = v.fixedIn ? ` ${c.green}fix: >=${v.fixedIn}${c.reset}` : '';
            lines.push(`    ${sColor}[${v.severity}]${c.reset} ${directLabel} ${c.white}${v.package}${c.reset} ${v.summary.slice(0, 60)}${fixStr}`);
        }
        if (report.vulnerabilities.length > 15) {
            lines.push(`    ${c.dim}... and ${report.vulnerabilities.length - 15} more${c.reset}`);
        }
    }
    lines.push('');
    lines.push(`  ${c.bold}Recommendations${c.reset}`);
    for (const r of report.recommendations) {
        const icon = r.startsWith('URGENT') ? `${c.red}!${c.reset}` : `${c.dim}-${c.reset}`;
        lines.push(`  ${icon} ${r}`);
    }
    return lines.join('\n');
}
// ── Format: Size ────────────────────────────────────────────────────
function formatSize(report, format) {
    if (format === 'json')
        return JSON.stringify(report, null, 2);
    if (format === 'markdown') {
        return [
            `# Size Analysis: ${report.name} v${report.version}`,
            '',
            `| Metric | Value |`,
            `|--------|-------|`,
            `| Self Size | ${(0, analyzer_1.formatBytes)(report.selfSize)} |`,
            `| File Count | ${report.selfFileCount} |`,
            `| Total Install Size | ${(0, analyzer_1.formatBytes)(report.totalInstallSize)} |`,
            `| Total Packages | ${report.totalPackages} |`,
            '',
            '## Largest Dependencies',
            '',
            '| Package | Size |',
            '|---------|------|',
            ...report.largest.map((l) => `| ${l.name}@${l.version} | ${(0, analyzer_1.formatBytes)(l.size)} |`),
        ].join('\n');
    }
    // Table format
    const lines = [];
    lines.push('');
    lines.push(`  ${c.bold}${c.cyan}Size Analysis: ${report.name}${c.reset} ${c.dim}v${report.version}${c.reset}`);
    lines.push(`  ${c.gray}${'─'.repeat(55)}${c.reset}`);
    lines.push('');
    lines.push(`  ${c.white}Self Size:${c.reset}           ${c.brightCyan}${(0, analyzer_1.formatBytes)(report.selfSize)}${c.reset}`);
    lines.push(`  ${c.white}File Count:${c.reset}          ${c.brightCyan}${report.selfFileCount}${c.reset}`);
    lines.push(`  ${c.white}Total Install Size:${c.reset}  ${c.brightCyan}${(0, analyzer_1.formatBytes)(report.totalInstallSize)}${c.reset}`);
    lines.push(`  ${c.white}Total Packages:${c.reset}      ${c.brightCyan}${report.totalPackages}${c.reset}`);
    if (report.largest.length > 0) {
        lines.push('');
        lines.push(`  ${c.bold}Largest Dependencies${c.reset}`);
        lines.push(`  ${c.gray}${'─'.repeat(55)}${c.reset}`);
        const maxSize = report.largest[0]?.size || 1;
        const barMax = 25;
        for (const dep of report.largest) {
            const barLen = Math.max(1, Math.round((dep.size / maxSize) * barMax));
            const bar = '\u2588'.repeat(barLen);
            let barColor = c.green;
            if (dep.size > 5 * 1024 * 1024)
                barColor = c.red;
            else if (dep.size > 1024 * 1024)
                barColor = c.yellow;
            else if (dep.size > 100 * 1024)
                barColor = c.cyan;
            lines.push(`  ${c.white}${dep.name.padEnd(30)}${c.reset}` +
                `${(0, analyzer_1.formatBytes)(dep.size).padStart(10)} ` +
                `${barColor}${bar}${c.reset}`);
        }
    }
    return lines.join('\n');
}
// ── Format: Licenses ────────────────────────────────────────────────
function formatLicenses(report, format) {
    if (format === 'json')
        return JSON.stringify(report, null, 2);
    if (format === 'markdown') {
        const lines = [
            `# License Report: ${report.name} v${report.version}`,
            `Root license: ${report.license}`,
            '',
            '## License Distribution',
            '',
            '| License | Count |',
            '|---------|-------|',
            ...Object.entries(report.summary)
                .sort((a, b) => b[1] - a[1])
                .map(([license, count]) => `| ${license} | ${count} |`),
        ];
        if (report.issues.length > 0) {
            lines.push('', '## Issues', '', ...report.issues.map((i) => `- ${i}`));
        }
        const dangerDeps = report.dependencies.filter((d) => d.risk === 'danger');
        const warnDeps = report.dependencies.filter((d) => d.risk === 'warning');
        if (dangerDeps.length > 0) {
            lines.push('', '## Incompatible Licenses', '');
            for (const d of dangerDeps)
                lines.push(`- **${d.name}** (${d.license}): ${d.reason}`);
        }
        if (warnDeps.length > 0) {
            lines.push('', '## Warnings', '');
            for (const d of warnDeps)
                lines.push(`- ${d.name} (${d.license}): ${d.reason}`);
        }
        return lines.join('\n');
    }
    // Table format
    const lines = [];
    lines.push('');
    lines.push(`  ${c.bold}${c.cyan}License Report: ${report.name}${c.reset} ${c.dim}v${report.version}${c.reset}`);
    lines.push(`  ${c.white}Root License: ${c.brightCyan}${report.license}${c.reset}`);
    lines.push(`  ${c.gray}${'─'.repeat(55)}${c.reset}`);
    // Distribution
    lines.push('');
    lines.push(`  ${c.bold}License Distribution${c.reset}`);
    const sorted = Object.entries(report.summary).sort((a, b) => b[1] - a[1]);
    for (const [license, count] of sorted) {
        const isGpl = license.toUpperCase().includes('GPL');
        const lColor = isGpl ? c.red : c.white;
        lines.push(`  ${lColor}${license.padEnd(25)}${c.reset}${c.dim}${count} package(s)${c.reset}`);
    }
    // Issues
    if (report.issues.length > 0) {
        lines.push('');
        lines.push(`  ${c.bold}${c.red}License Issues (${report.issues.length})${c.reset}`);
        for (const issue of report.issues) {
            lines.push(`  ${c.red}!${c.reset} ${issue}`);
        }
    }
    // Flagged deps
    const dangerDeps = report.dependencies.filter((d) => d.risk === 'danger');
    const warnDeps = report.dependencies.filter((d) => d.risk === 'warning');
    if (dangerDeps.length > 0) {
        lines.push('');
        lines.push(`  ${c.bold}${c.red}Incompatible (${dangerDeps.length})${c.reset}`);
        for (const d of dangerDeps) {
            lines.push(`    ${c.red}X${c.reset} ${c.white}${d.name}${c.reset} ${c.dim}@${d.version}${c.reset} — ${c.red}${d.license}${c.reset} ${c.dim}${d.reason}${c.reset}`);
        }
    }
    if (warnDeps.length > 0) {
        lines.push('');
        lines.push(`  ${c.bold}${c.yellow}Warnings (${warnDeps.length})${c.reset}`);
        for (const d of warnDeps.slice(0, 15)) {
            lines.push(`    ${c.yellow}?${c.reset} ${c.white}${d.name}${c.reset} ${c.dim}@${d.version}${c.reset} — ${c.yellow}${d.license}${c.reset}`);
        }
        if (warnDeps.length > 15) {
            lines.push(`    ${c.dim}... and ${warnDeps.length - 15} more${c.reset}`);
        }
    }
    if (report.issues.length === 0 && dangerDeps.length === 0) {
        lines.push('');
        lines.push(`  ${c.green}${c.bold}No license compatibility issues found!${c.reset}`);
    }
    return lines.join('\n');
}
// ── Format: Alternatives ────────────────────────────────────────────
function formatAlternatives(name, alts, format) {
    if (format === 'json')
        return JSON.stringify({ package: name, alternatives: alts }, null, 2);
    if (format === 'markdown') {
        return [
            `# Alternatives to ${name}`,
            '',
            '| Package | Version | Downloads/wk | Stars | License | Score |',
            '|---------|---------|-------------|-------|---------|-------|',
            ...alts.map((a) => `| [${a.name}](https://npmjs.com/package/${a.name}) | ${a.version} | ${(0, analyzer_1.formatNumber)(a.weeklyDownloads)} | ${(0, analyzer_1.formatNumber)(a.stars)} | ${a.license || '?'} | ${(a.score * 100).toFixed(0)} |`),
        ].join('\n');
    }
    // Table format
    const lines = [];
    lines.push('');
    lines.push(`  ${c.bold}${c.cyan}Alternatives to ${c.white}${name}${c.reset}`);
    lines.push(`  ${c.gray}${'─'.repeat(80)}${c.reset}`);
    if (alts.length === 0) {
        lines.push(`  ${c.dim}No alternatives found${c.reset}`);
        return lines.join('\n');
    }
    // Header
    lines.push(`  ${c.bold}${'Package'.padEnd(25)}${'Downloads/wk'.padEnd(15)}${'Stars'.padEnd(10)}${'License'.padEnd(12)}${'Score'.padEnd(8)}${'Published'}${c.reset}`);
    lines.push(`  ${c.gray}${'─'.repeat(80)}${c.reset}`);
    for (const alt of alts) {
        lines.push(`  ${c.white}${alt.name.padEnd(25)}${c.reset}` +
            `${c.brightCyan}${(0, analyzer_1.formatNumber)(alt.weeklyDownloads).padEnd(15)}${c.reset}` +
            `${c.yellow}${(0, analyzer_1.formatNumber)(alt.stars).padEnd(10)}${c.reset}` +
            `${c.dim}${(alt.license || '?').padEnd(12)}${c.reset}` +
            `${c.green}${(alt.score * 100).toFixed(0).padEnd(8)}${c.reset}` +
            `${c.dim}${relativeTime(alt.lastPublish)}${c.reset}`);
        if (alt.description) {
            lines.push(`  ${c.dim}  ${alt.description.slice(0, 75)}${c.reset}`);
        }
    }
    return lines.join('\n');
}
// ── Format: Batch check ─────────────────────────────────────────────
function formatBatch(results, format) {
    if (format === 'json')
        return JSON.stringify(results, null, 2);
    if (format === 'markdown') {
        return [
            `# Dependency Check (${results.length} packages)`,
            '',
            '| Package | Version | License | Downloads/wk | Size | Deps | Vulns | Published |',
            '|---------|---------|---------|-------------|------|------|-------|-----------|',
            ...results.map((r) => `| ${r.name} | ${r.version} | ${r.license || '?'} | ${(0, analyzer_1.formatNumber)(r.weeklyDownloads)} | ${(0, analyzer_1.formatBytes)(r.unpackedSize)} | ${r.depCount} | ${r.vulnerabilities} | ${relativeTime(r.lastPublish)} |`),
        ].join('\n');
    }
    // Table format
    const lines = [];
    const nameW = Math.max(25, ...results.map((r) => r.name.length + 2));
    lines.push('');
    lines.push(`  ${c.bold}${c.cyan}Dependency Check${c.reset} ${c.dim}(${results.length} packages)${c.reset}`);
    lines.push(`  ${c.gray}${'─'.repeat(nameW + 65)}${c.reset}`);
    // Header
    lines.push(`  ${c.bold}${'Package'.padEnd(nameW)}${'Version'.padEnd(12)}${'License'.padEnd(10)}${'DL/wk'.padEnd(10)}${'Size'.padEnd(10)}${'Deps'.padEnd(6)}${'Vulns'.padEnd(7)}${'Published'}${c.reset}`);
    lines.push(`  ${c.gray}${'─'.repeat(nameW + 65)}${c.reset}`);
    for (const r of results) {
        const vulnColor = r.vulnerabilities > 0 ? c.red : c.green;
        lines.push(`  ${c.white}${r.name.padEnd(nameW)}${c.reset}` +
            `${c.dim}${r.version.padEnd(12)}${c.reset}` +
            `${c.dim}${(r.license || '?').padEnd(10)}${c.reset}` +
            `${c.brightCyan}${(0, analyzer_1.formatNumber)(r.weeklyDownloads).padEnd(10)}${c.reset}` +
            `${c.dim}${(0, analyzer_1.formatBytes)(r.unpackedSize).padEnd(10)}${c.reset}` +
            `${c.dim}${String(r.depCount).padEnd(6)}${c.reset}` +
            `${vulnColor}${String(r.vulnerabilities).padEnd(7)}${c.reset}` +
            `${c.dim}${relativeTime(r.lastPublish)}${c.reset}`);
    }
    // Summary
    const totalVulns = results.reduce((s, r) => s + r.vulnerabilities, 0);
    const totalSize = results.reduce((s, r) => s + r.unpackedSize, 0);
    lines.push(`  ${c.gray}${'─'.repeat(nameW + 65)}${c.reset}`);
    lines.push(`  ${c.bold}Total size: ${(0, analyzer_1.formatBytes)(totalSize)}${c.reset}  ${c.bold}Vulnerabilities: ${totalVulns > 0 ? c.red : c.green}${totalVulns}${c.reset}`);
    return lines.join('\n');
}
// ── Tree rendering helpers ──────────────────────────────────────────
const depthColors = [c.white, c.cyan, c.green, c.yellow, c.magenta, c.blue, c.brightCyan, c.brightGreen];
function renderTreeColored(node, indent = '') {
    const lines = [];
    lines.push(`${indent}${c.bold}${c.white}${node.name}${c.reset} ${c.dim}@${node.version}${c.reset}`);
    function render(n, prefix, isLast) {
        const connector = isLast ? '\u2514\u2500\u2500 ' : '\u251C\u2500\u2500 ';
        const color = depthColors[n.depth % depthColors.length];
        const circularMark = n.circular ? ` ${c.yellow}[circular]${c.reset}` : '';
        const sizeStr = n.size ? ` ${c.dim}(${(0, analyzer_1.formatBytes)(n.size)})${c.reset}` : '';
        lines.push(`${prefix}${c.gray}${connector}${c.reset}${color}${n.name}${c.reset} ${c.dim}@${n.version}${c.reset}${sizeStr}${circularMark}`);
        const childPrefix = prefix + (isLast ? '    ' : '\u2502   ');
        for (let i = 0; i < n.dependencies.length; i++) {
            render(n.dependencies[i], childPrefix, i === n.dependencies.length - 1);
        }
    }
    for (let i = 0; i < node.dependencies.length; i++) {
        render(node.dependencies[i], indent, i === node.dependencies.length - 1);
    }
    return lines.join('\n');
}
function renderTreePlain(node) {
    const lines = [];
    lines.push(`${node.name}@${node.version}`);
    function render(n, prefix, isLast) {
        const connector = isLast ? '└── ' : '├── ';
        const circular = n.circular ? ' [circular]' : '';
        lines.push(`${prefix}${connector}${n.name}@${n.version}${circular}`);
        const childPrefix = prefix + (isLast ? '    ' : '│   ');
        for (let i = 0; i < n.dependencies.length; i++) {
            render(n.dependencies[i], childPrefix, i === n.dependencies.length - 1);
        }
    }
    for (let i = 0; i < node.dependencies.length; i++) {
        render(node.dependencies[i], '', i === node.dependencies.length - 1);
    }
    return lines.join('\n');
}
//# sourceMappingURL=formatter.js.map