"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.format = format;
// Terminal colors (ANSI)
const color = {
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
};
const TYPE_COLORS = {
    feat: color.green,
    fix: color.red,
    perf: color.yellow,
    refactor: color.cyan,
    docs: color.blue,
    test: color.magenta,
    build: color.yellow,
    ci: color.blue,
    style: color.magenta,
    chore: color.gray,
    revert: color.red,
    other: color.white,
};
function format(groups, outputFormat, title, dateStr, noColor) {
    switch (outputFormat) {
        case 'json':
            return formatJSON(groups, title, dateStr);
        case 'plain':
            return formatPlain(groups, title, dateStr, noColor);
        case 'markdown':
        default:
            return formatMarkdown(groups, title, dateStr);
    }
}
function formatMarkdown(groups, title, dateStr) {
    const lines = [];
    lines.push(`# ${title}`);
    lines.push('');
    lines.push(`> Generated on ${dateStr}`);
    lines.push('');
    // Breaking changes summary
    const breakingCommits = groups.flatMap(g => g.commits.filter(c => c.breaking));
    if (breakingCommits.length > 0) {
        lines.push('## \u26A0\uFE0F Breaking Changes');
        lines.push('');
        for (const c of breakingCommits) {
            lines.push(`- **${c.subject}** ([${c.shortHash}](../../commit/${c.hash})) — ${c.author}`);
        }
        lines.push('');
    }
    // Stats
    const totalCommits = groups.reduce((sum, g) => sum + g.commits.length, 0);
    const authors = new Set(groups.flatMap(g => g.commits.map(c => c.author)));
    lines.push(`**${totalCommits}** commits by **${authors.size}** contributor${authors.size !== 1 ? 's' : ''}`);
    lines.push('');
    lines.push('---');
    lines.push('');
    for (const group of groups) {
        lines.push(`## ${group.emoji} ${group.label}`);
        lines.push('');
        for (const commit of group.commits) {
            const scope = commit.scope ? `**${commit.scope}:** ` : '';
            const breaking = commit.breaking ? ' \u26A0\uFE0F' : '';
            lines.push(`- ${scope}${commit.subject}${breaking} (\`${commit.shortHash}\`) — *${commit.author}* (${commit.date})`);
        }
        lines.push('');
    }
    return lines.join('\n');
}
function formatPlain(groups, title, dateStr, noColor) {
    const c = noColor
        ? Object.fromEntries(Object.keys(color).map(k => [k, '']))
        : color;
    const lines = [];
    lines.push('');
    lines.push(`${c.bold}${c.cyan}${'='.repeat(60)}${c.reset}`);
    lines.push(`${c.bold}${c.white}  ${title}${c.reset}`);
    lines.push(`${c.dim}  ${dateStr}${c.reset}`);
    lines.push(`${c.bold}${c.cyan}${'='.repeat(60)}${c.reset}`);
    lines.push('');
    // Breaking changes
    const breakingCommits = groups.flatMap(g => g.commits.filter(c => c.breaking));
    if (breakingCommits.length > 0) {
        lines.push(`${c.bold}${c.red}  \u26A0  BREAKING CHANGES${c.reset}`);
        lines.push(`${c.red}  ${'-'.repeat(40)}${c.reset}`);
        for (const commit of breakingCommits) {
            lines.push(`  ${c.red}\u25CF${c.reset} ${commit.subject} ${c.dim}(${commit.shortHash})${c.reset}`);
        }
        lines.push('');
    }
    // Stats
    const totalCommits = groups.reduce((sum, g) => sum + g.commits.length, 0);
    const authors = new Set(groups.flatMap(g => g.commits.map(cm => cm.author)));
    lines.push(`${c.dim}  ${totalCommits} commits by ${authors.size} contributor${authors.size !== 1 ? 's' : ''}${c.reset}`);
    lines.push('');
    for (const group of groups) {
        const tc = TYPE_COLORS[group.type] || c.white;
        lines.push(`${c.bold}${tc}  ${group.emoji}  ${group.label.toUpperCase()}${c.reset}`);
        lines.push(`${tc}  ${'-'.repeat(40)}${c.reset}`);
        for (const commit of group.commits) {
            const scope = commit.scope ? `${c.yellow}[${commit.scope}]${c.reset} ` : '';
            const breaking = commit.breaking ? ` ${c.red}\u26A0${c.reset}` : '';
            lines.push(`  ${tc}\u25CF${c.reset} ${scope}${commit.subject}${breaking}`);
            lines.push(`    ${c.dim}${commit.shortHash} \u2022 ${commit.author} \u2022 ${commit.date}${c.reset}`);
        }
        lines.push('');
    }
    lines.push(`${c.bold}${c.cyan}${'='.repeat(60)}${c.reset}`);
    lines.push('');
    return lines.join('\n');
}
function formatJSON(groups, title, dateStr) {
    const data = {
        title,
        generatedAt: dateStr,
        stats: {
            totalCommits: groups.reduce((sum, g) => sum + g.commits.length, 0),
            authors: [...new Set(groups.flatMap(g => g.commits.map(c => c.author)))],
            breakingChanges: groups.flatMap(g => g.commits.filter(c => c.breaking)).length,
        },
        groups: groups.map(g => ({
            type: g.type,
            label: g.label,
            emoji: g.emoji,
            commits: g.commits.map(c => ({
                hash: c.hash,
                shortHash: c.shortHash,
                author: c.author,
                email: c.email,
                date: c.date,
                scope: c.scope,
                subject: c.subject,
                breaking: c.breaking,
            })),
        })),
    };
    return JSON.stringify(data, null, 2);
}
//# sourceMappingURL=formatter.js.map