"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAuthorStats = getAuthorStats;
exports.getActivityStats = getActivityStats;
exports.renderAuthorsTable = renderAuthorsTable;
exports.renderActivity = renderActivity;
exports.renderChurn = renderChurn;
exports.renderWordCloud = renderWordCloud;
exports.renderCompare = renderCompare;
const chalk_1 = __importDefault(require("chalk"));
function getAuthorStats(commits) {
    const authorMap = new Map();
    for (const c of commits) {
        const key = c.email.toLowerCase();
        if (authorMap.has(key)) {
            const a = authorMap.get(key);
            a.commits++;
            a.insertions += c.insertions;
            a.deletions += c.deletions;
            a.filesChanged += c.filesChanged;
            if (c.date < a.firstCommit)
                a.firstCommit = c.date;
            if (c.date > a.lastCommit)
                a.lastCommit = c.date;
        }
        else {
            authorMap.set(key, {
                name: c.author,
                email: c.email,
                commits: 1,
                insertions: c.insertions,
                deletions: c.deletions,
                filesChanged: c.filesChanged,
                firstCommit: c.date,
                lastCommit: c.date,
            });
        }
    }
    return Array.from(authorMap.values()).sort((a, b) => b.commits - a.commits);
}
function getActivityStats(commits) {
    const hourly = new Array(24).fill(0);
    const daily = new Array(7).fill(0);
    for (const c of commits) {
        hourly[c.date.getHours()]++;
        daily[c.date.getDay()]++;
    }
    const hourlyPeak = hourly.indexOf(Math.max(...hourly));
    const dailyPeak = daily.indexOf(Math.max(...daily));
    return { hourly, daily, hourlyPeak, dailyPeak };
}
function renderAuthorsTable(authors) {
    if (authors.length === 0) {
        return chalk_1.default.yellow('No commit authors found.');
    }
    const lines = [];
    lines.push('');
    lines.push(chalk_1.default.bold.cyan('  Top Contributors'));
    lines.push('');
    // Header
    const header = chalk_1.default.gray('  # ') +
        chalk_1.default.bold('Author'.padEnd(25)) +
        chalk_1.default.bold('Commits'.padStart(10)) +
        chalk_1.default.bold('++'.padStart(10)) +
        chalk_1.default.bold('--'.padStart(10)) +
        chalk_1.default.bold('Files'.padStart(10));
    lines.push(header);
    lines.push(chalk_1.default.gray('  ' + '\u2500'.repeat(75)));
    const top = authors.slice(0, 20);
    for (let i = 0; i < top.length; i++) {
        const a = top[i];
        const rank = chalk_1.default.gray((i + 1).toString().padStart(2) + ' ');
        const name = a.name.length > 24 ? a.name.slice(0, 22) + '..' : a.name;
        const bar = renderMiniBar(a.commits, authors[0].commits, 8);
        const line = '  ' +
            rank +
            chalk_1.default.white(name.padEnd(25)) +
            chalk_1.default.cyan(a.commits.toString().padStart(8)) +
            ' ' +
            bar +
            chalk_1.default.green((' +' + a.insertions).padStart(10)) +
            chalk_1.default.red((' -' + a.deletions).padStart(10)) +
            chalk_1.default.yellow(a.filesChanged.toString().padStart(10));
        lines.push(line);
    }
    if (authors.length > 20) {
        lines.push(chalk_1.default.gray(`  ... and ${authors.length - 20} more`));
    }
    lines.push('');
    return lines.join('\n');
}
function renderActivity(stats) {
    const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const lines = [];
    lines.push('');
    lines.push(chalk_1.default.bold.cyan('  Commit Activity by Hour'));
    lines.push('');
    const maxHourly = Math.max(1, ...stats.hourly);
    for (let h = 0; h < 24; h++) {
        const count = stats.hourly[h];
        const barLen = Math.round((count / maxHourly) * 40);
        const bar = '\u2588'.repeat(barLen);
        const hour = h.toString().padStart(2, '0') + ':00';
        const isPeak = h === stats.hourlyPeak;
        let barColor = chalk_1.default.green;
        if (count / maxHourly > 0.75)
            barColor = chalk_1.default.redBright;
        else if (count / maxHourly > 0.5)
            barColor = chalk_1.default.yellowBright;
        else if (count / maxHourly > 0.25)
            barColor = chalk_1.default.greenBright;
        const label = isPeak ? chalk_1.default.bold.yellow('\u2605 ') : '  ';
        lines.push(`  ${chalk_1.default.gray(hour)} ${label}${barColor(bar)} ${chalk_1.default.gray(count.toString())}`);
    }
    lines.push('');
    lines.push(chalk_1.default.bold.cyan('  Commit Activity by Day'));
    lines.push('');
    const maxDaily = Math.max(1, ...stats.daily);
    for (let d = 0; d < 7; d++) {
        const count = stats.daily[d];
        const barLen = Math.round((count / maxDaily) * 40);
        const bar = '\u2588'.repeat(barLen);
        const isPeak = d === stats.dailyPeak;
        let barColor = chalk_1.default.blue;
        if (count / maxDaily > 0.75)
            barColor = chalk_1.default.magentaBright;
        else if (count / maxDaily > 0.5)
            barColor = chalk_1.default.cyanBright;
        else if (count / maxDaily > 0.25)
            barColor = chalk_1.default.blueBright;
        const label = isPeak ? chalk_1.default.bold.yellow('\u2605 ') : '  ';
        lines.push(`  ${chalk_1.default.gray(DAYS[d])} ${label}${barColor(bar)} ${chalk_1.default.gray(count.toString())}`);
    }
    lines.push('');
    return lines.join('\n');
}
function renderChurn(files, limit = 20) {
    var _a;
    if (files.length === 0) {
        return chalk_1.default.yellow('No file changes found.');
    }
    const lines = [];
    lines.push('');
    lines.push(chalk_1.default.bold.cyan('  File Churn Analysis (most changed files)'));
    lines.push('');
    const header = chalk_1.default.gray('  # ') +
        chalk_1.default.bold('File'.padEnd(50)) +
        chalk_1.default.bold('Changes'.padStart(10)) +
        chalk_1.default.bold('++'.padStart(10)) +
        chalk_1.default.bold('--'.padStart(10)) +
        chalk_1.default.bold('Commits'.padStart(10));
    lines.push(header);
    lines.push(chalk_1.default.gray('  ' + '\u2500'.repeat(90)));
    const top = files.slice(0, limit);
    const maxChanges = ((_a = top[0]) === null || _a === void 0 ? void 0 : _a.changes) || 1;
    for (let i = 0; i < top.length; i++) {
        const f = top[i];
        const rank = chalk_1.default.gray((i + 1).toString().padStart(2) + ' ');
        const name = f.file.length > 49 ? '..' + f.file.slice(f.file.length - 47) : f.file;
        const bar = renderMiniBar(f.changes, maxChanges, 6);
        const line = '  ' +
            rank +
            chalk_1.default.white(name.padEnd(50)) +
            chalk_1.default.yellow(f.changes.toString().padStart(8)) +
            ' ' +
            bar +
            chalk_1.default.green((' +' + f.insertions).padStart(10)) +
            chalk_1.default.red((' -' + f.deletions).padStart(10)) +
            chalk_1.default.cyan(f.commits.toString().padStart(10));
        lines.push(line);
    }
    if (files.length > limit) {
        lines.push(chalk_1.default.gray(`  ... and ${files.length - limit} more files`));
    }
    lines.push('');
    return lines.join('\n');
}
function renderWordCloud(commits, limit = 30) {
    // Common words to exclude
    const stopWords = new Set([
        'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
        'of', 'with', 'by', 'from', 'is', 'it', 'this', 'that', 'are', 'was',
        'be', 'have', 'has', 'had', 'not', 'no', 'do', 'did', 'does', 'will',
        'would', 'could', 'should', 'may', 'might', 'can', 'shall', 'as', 'if',
        'when', 'than', 'into', 'so', 'we', 'they', 'them', 'he', 'she', 'i',
        'my', 'your', 'its', 'our', 'their', 'some', 'all', 'any', 'each',
        'up', 'out', 'about', 'been', 'also', 'more', 'only', 'just', 'now',
        'then', 'here', 'there', 'where', 'which', 'who', 'what', 'how',
        'after', 'before', 'over', 'under', 'between', 'through', 'during',
        'without', 'within', 'along', 'following', 'across', 'behind',
        'beyond', 'plus', 'except', 'since', 'until', 'unless',
    ]);
    const wordCounts = new Map();
    for (const c of commits) {
        const words = c.message
            .toLowerCase()
            .replace(/[^a-z0-9\s-]/g, ' ')
            .split(/\s+/)
            .filter((w) => w.length > 2 && !stopWords.has(w));
        for (const word of words) {
            wordCounts.set(word, (wordCounts.get(word) || 0) + 1);
        }
    }
    const sorted = Array.from(wordCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit);
    if (sorted.length === 0) {
        return chalk_1.default.yellow('No words found in commit messages.');
    }
    const lines = [];
    lines.push('');
    lines.push(chalk_1.default.bold.cyan('  Commit Message Word Cloud'));
    lines.push('');
    const maxCount = sorted[0][1];
    const colors = [
        chalk_1.default.redBright,
        chalk_1.default.yellowBright,
        chalk_1.default.greenBright,
        chalk_1.default.cyanBright,
        chalk_1.default.blueBright,
        chalk_1.default.magentaBright,
        chalk_1.default.white,
        chalk_1.default.gray,
    ];
    for (let i = 0; i < sorted.length; i++) {
        const [word, count] = sorted[i];
        const barLen = Math.round((count / maxCount) * 30);
        const bar = '\u2588'.repeat(barLen);
        const colorIndex = Math.min(Math.floor((i / sorted.length) * colors.length), colors.length - 1);
        const colorFn = colors[colorIndex];
        lines.push(`  ${chalk_1.default.gray((i + 1).toString().padStart(3))} ${colorFn(word.padEnd(20))} ${colorFn(bar)} ${chalk_1.default.gray(count.toString())}`);
    }
    lines.push('');
    return lines.join('\n');
}
function renderCompare(rangeSpec, commits) {
    const lines = [];
    lines.push('');
    lines.push(chalk_1.default.bold.cyan(`  Branch Comparison: ${rangeSpec}`));
    lines.push('');
    if (commits.length === 0) {
        lines.push(chalk_1.default.yellow('  No differences found in the specified range.'));
        lines.push('');
        return lines.join('\n');
    }
    const authors = getAuthorStats(commits);
    const totalInsertions = commits.reduce((s, c) => s + c.insertions, 0);
    const totalDeletions = commits.reduce((s, c) => s + c.deletions, 0);
    const totalFiles = commits.reduce((s, c) => s + c.filesChanged, 0);
    const firstDate = new Date(Math.min(...commits.map((c) => c.date.getTime())));
    const lastDate = new Date(Math.max(...commits.map((c) => c.date.getTime())));
    const daySpan = Math.max(1, Math.ceil((lastDate.getTime() - firstDate.getTime()) / (1000 * 60 * 60 * 24)));
    lines.push(`  ${chalk_1.default.bold('Commits:')}       ${chalk_1.default.cyan(commits.length.toString())}`);
    lines.push(`  ${chalk_1.default.bold('Authors:')}       ${chalk_1.default.cyan(authors.length.toString())}`);
    lines.push(`  ${chalk_1.default.bold('Insertions:')}    ${chalk_1.default.green('+' + totalInsertions)}`);
    lines.push(`  ${chalk_1.default.bold('Deletions:')}     ${chalk_1.default.red('-' + totalDeletions)}`);
    lines.push(`  ${chalk_1.default.bold('Files touched:')} ${chalk_1.default.yellow(totalFiles.toString())}`);
    lines.push(`  ${chalk_1.default.bold('Time span:')}     ${chalk_1.default.white(daySpan + ' days')} (${firstDate.toISOString().slice(0, 10)} to ${lastDate.toISOString().slice(0, 10)})`);
    lines.push(`  ${chalk_1.default.bold('Avg/day:')}       ${chalk_1.default.white((commits.length / daySpan).toFixed(1))} commits/day`);
    lines.push('');
    lines.push(chalk_1.default.bold('  Top contributors:'));
    for (let i = 0; i < Math.min(5, authors.length); i++) {
        const a = authors[i];
        lines.push(`    ${chalk_1.default.gray((i + 1) + '.')} ${chalk_1.default.white(a.name)} ${chalk_1.default.gray('(' + a.commits + ' commits, ')}${chalk_1.default.green('+' + a.insertions)} ${chalk_1.default.red('-' + a.deletions)}${chalk_1.default.gray(')')}`);
    }
    lines.push('');
    return lines.join('\n');
}
function renderMiniBar(value, max, width) {
    const filled = Math.round((value / max) * width);
    return chalk_1.default.cyan('\u2588'.repeat(filled) + chalk_1.default.gray('\u2591'.repeat(width - filled)));
}
//# sourceMappingURL=stats.js.map