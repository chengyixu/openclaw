"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatCommitPretty = formatCommitPretty;
exports.formatCommitOneline = formatCommitOneline;
exports.formatCommitJSON = formatCommitJSON;
exports.formatFileChangesTable = formatFileChangesTable;
exports.formatFileChangesJSON = formatFileChangesJSON;
exports.formatBranchesTable = formatBranchesTable;
exports.formatBranchesJSON = formatBranchesJSON;
const colors_1 = require("./colors");
const cli_table3_1 = __importDefault(require("cli-table3"));
function formatCommitPretty(commit) {
    const lines = [];
    let refStr = '';
    if (commit.refs) {
        refStr = ` (${colors_1.c.ref(commit.refs)})`;
    }
    lines.push(`${colors_1.c.hash(commit.shortHash)}${refStr} ${colors_1.c.subject(commit.subject)}`);
    lines.push(`  ${colors_1.c.dim('Author:')} ${colors_1.c.author(commit.author)} ${colors_1.c.dim(`<${commit.email}>`)}`);
    lines.push(`  ${colors_1.c.dim('Date:')}   ${colors_1.c.date(formatDate(commit.date))}`);
    return lines.join('\n');
}
function formatCommitOneline(commit) {
    let refStr = '';
    if (commit.refs) {
        refStr = ` ${colors_1.c.ref(`(${commit.refs})`)}`;
    }
    return `${colors_1.c.hash(commit.shortHash)}${refStr} ${commit.subject} ${colors_1.c.dim(`- ${commit.author}, ${formatRelativeDate(commit.date)}`)}`;
}
function formatCommitJSON(commits) {
    return JSON.stringify(commits.map(commit => ({
        hash: commit.hash,
        shortHash: commit.shortHash,
        author: commit.author,
        email: commit.email,
        date: commit.date,
        subject: commit.subject,
        refs: commit.refs || undefined,
    })), null, 2);
}
function formatFileChangesTable(files, limit = 25) {
    const table = new cli_table3_1.default({
        head: [
            colors_1.c.header('Rank'),
            colors_1.c.header('File'),
            colors_1.c.header('+Added'),
            colors_1.c.header('-Deleted'),
            colors_1.c.header('Total'),
            colors_1.c.header('Activity'),
        ],
        colWidths: [6, 50, 10, 10, 10, 45],
        style: { head: [], border: ['gray'] },
    });
    const maxTotal = files.length > 0 ? files[0].total : 0;
    const top = files.slice(0, limit);
    top.forEach((f, i) => {
        table.push([
            colors_1.c.dim(`#${i + 1}`),
            truncate(f.file, 48),
            colors_1.c.added(`+${f.additions}`),
            colors_1.c.deleted(`-${f.deletions}`),
            String(f.total),
            (0, colors_1.barChart)(f.total, maxTotal, 40),
        ]);
    });
    return table.toString();
}
function formatFileChangesJSON(files) {
    return JSON.stringify(files, null, 2);
}
function formatBranchesTable(branches) {
    const table = new cli_table3_1.default({
        head: [
            colors_1.c.header(''),
            colors_1.c.header('Branch'),
            colors_1.c.header('Last Commit'),
            colors_1.c.header('Date'),
            colors_1.c.header('Upstream'),
        ],
        style: { head: [], border: ['gray'] },
    });
    branches.forEach(b => {
        const indicator = b.current ? colors_1.c.success('\u25CF') : ' ';
        const nameColor = b.current ? colors_1.c.branch : b.name.startsWith('remotes/') ? colors_1.c.dim : colors_1.c.info;
        table.push([
            indicator,
            nameColor(b.name),
            colors_1.c.hash(b.lastCommit),
            colors_1.c.date(b.lastCommitDate),
            b.upstream ? colors_1.c.dim(b.upstream) : colors_1.c.dim('-'),
        ]);
    });
    return table.toString();
}
function formatBranchesJSON(branches) {
    return JSON.stringify(branches, null, 2);
}
function formatDate(isoDate) {
    const d = new Date(isoDate);
    return d.toLocaleString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        weekday: 'short',
    });
}
function formatRelativeDate(isoDate) {
    const now = Date.now();
    const then = new Date(isoDate).getTime();
    const diff = now - then;
    const mins = Math.floor(diff / 60000);
    if (mins < 1)
        return 'just now';
    if (mins < 60)
        return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24)
        return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 30)
        return `${days}d ago`;
    const months = Math.floor(days / 30);
    if (months < 12)
        return `${months}mo ago`;
    const years = Math.floor(months / 12);
    return `${years}y ago`;
}
function truncate(str, len) {
    if (str.length <= len)
        return str;
    return str.slice(0, len - 3) + '...';
}
//# sourceMappingURL=formatters.js.map