"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.statsCommand = statsCommand;
const git_1 = require("../git");
const colors_1 = require("../colors");
const cli_table3_1 = __importDefault(require("cli-table3"));
function statsCommand(opts) {
    const commits = (0, git_1.getLog)({ since: opts.since, until: opts.until });
    if (commits.length === 0) {
        console.log(colors_1.c.dim('No commits found.'));
        return;
    }
    if (opts.format === 'json') {
        console.log(JSON.stringify(buildStatsData(commits), null, 2));
        return;
    }
    const totalCount = (0, git_1.getTotalCommitCount)();
    const firstDate = (0, git_1.getFirstCommitDate)();
    const branch = (0, git_1.getCurrentBranch)();
    // Header
    console.log(colors_1.c.header('\n  Repository Statistics\n'));
    console.log(`  ${colors_1.c.dim('Branch:')}      ${colors_1.c.branch(branch)}`);
    console.log(`  ${colors_1.c.dim('Total:')}       ${colors_1.c.success(String(totalCount))} commits`);
    console.log(`  ${colors_1.c.dim('Analyzed:')}    ${colors_1.c.info(String(commits.length))} commits`);
    if (firstDate) {
        console.log(`  ${colors_1.c.dim('First:')}       ${colors_1.c.date(new Date(firstDate).toLocaleDateString())}`);
    }
    console.log();
    // Commits per author
    printAuthorStats(commits);
    // Day of week distribution
    printDayOfWeekStats(commits);
    // Hour heatmap
    printHourHeatmap(commits);
    // Weekly sparkline
    printWeeklyActivity(commits);
}
function buildStatsData(commits) {
    const authorMap = new Map();
    const dayMap = new Map();
    const hourMap = new Map();
    commits.forEach(commit => {
        authorMap.set(commit.author, (authorMap.get(commit.author) || 0) + 1);
        const d = new Date(commit.date);
        dayMap.set(d.getDay(), (dayMap.get(d.getDay()) || 0) + 1);
        hourMap.set(d.getHours(), (hourMap.get(d.getHours()) || 0) + 1);
    });
    return {
        totalCommits: commits.length,
        authors: Object.fromEntries(authorMap),
        byDayOfWeek: Object.fromEntries(dayMap),
        byHour: Object.fromEntries(hourMap),
    };
}
function printAuthorStats(commits) {
    const authorMap = new Map();
    commits.forEach(commit => {
        authorMap.set(commit.author, (authorMap.get(commit.author) || 0) + 1);
    });
    const sorted = Array.from(authorMap.entries()).sort((a, b) => b[1] - a[1]);
    const maxCount = sorted[0][1];
    console.log(colors_1.c.header('  Commits by Author\n'));
    const table = new cli_table3_1.default({
        head: [colors_1.c.header('Author'), colors_1.c.header('Commits'), colors_1.c.header('%'), colors_1.c.header('Activity')],
        colWidths: [30, 10, 8, 45],
        style: { head: [], border: ['gray'] },
    });
    sorted.slice(0, 15).forEach(([author, count]) => {
        const pct = ((count / commits.length) * 100).toFixed(1);
        table.push([
            colors_1.c.author(author),
            String(count),
            colors_1.c.dim(`${pct}%`),
            (0, colors_1.barChart)(count, maxCount, 40),
        ]);
    });
    console.log(table.toString());
    console.log();
}
function printDayOfWeekStats(commits) {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const dayCounts = new Array(7).fill(0);
    commits.forEach(commit => {
        const d = new Date(commit.date);
        dayCounts[d.getDay()]++;
    });
    const maxDay = Math.max(...dayCounts);
    console.log(colors_1.c.header('  Commits by Day of Week\n'));
    days.forEach((day, i) => {
        const count = dayCounts[i];
        const bar = (0, colors_1.barChart)(count, maxDay, 30);
        const countStr = String(count).padStart(5);
        console.log(`  ${colors_1.c.info(day)} ${colors_1.c.dim(countStr)} ${bar}`);
    });
    console.log();
}
function printHourHeatmap(commits) {
    const hourCounts = new Array(24).fill(0);
    commits.forEach(commit => {
        const d = new Date(commit.date);
        hourCounts[d.getHours()]++;
    });
    const maxHour = Math.max(...hourCounts);
    console.log(colors_1.c.header('  Commit Heatmap by Hour\n'));
    // Hour labels
    let hourLabels = '  ';
    for (let h = 0; h < 24; h++) {
        hourLabels += String(h).padStart(2) + ' ';
    }
    console.log(colors_1.c.dim(hourLabels));
    // Heatmap row
    let heatRow = '  ';
    for (let h = 0; h < 24; h++) {
        heatRow += ' ' + (0, colors_1.heatColor)(hourCounts[h], maxHour) + ' ';
    }
    console.log(heatRow);
    // Count row
    let countRow = '  ';
    for (let h = 0; h < 24; h++) {
        countRow += colors_1.c.dim(String(hourCounts[h]).padStart(2)) + ' ';
    }
    console.log(countRow);
    console.log();
    console.log(`  ${colors_1.c.dim('Legend:')} ${(0, colors_1.heatColor)(0, 1)} low  ${(0, colors_1.heatColor)(1, 4)} ${(0, colors_1.heatColor)(2, 4)} ${(0, colors_1.heatColor)(3, 4)} ${(0, colors_1.heatColor)(4, 4)} high`);
    console.log();
}
function printWeeklyActivity(commits) {
    if (commits.length === 0)
        return;
    // Group by week
    const weekMap = new Map();
    commits.forEach(commit => {
        const d = new Date(commit.date);
        const weekStart = new Date(d);
        weekStart.setDate(d.getDate() - d.getDay());
        const key = weekStart.toISOString().slice(0, 10);
        weekMap.set(key, (weekMap.get(key) || 0) + 1);
    });
    const sortedWeeks = Array.from(weekMap.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    const values = sortedWeeks.map(w => w[1]);
    if (values.length > 1) {
        console.log(colors_1.c.header('  Weekly Activity Sparkline\n'));
        const spark = (0, colors_1.sparkline)(values.slice(-52)); // last 52 weeks
        const firstWeek = sortedWeeks[Math.max(0, sortedWeeks.length - 52)][0];
        const lastWeek = sortedWeeks[sortedWeeks.length - 1][0];
        console.log(`  ${colors_1.c.dim(firstWeek)} ${spark} ${colors_1.c.dim(lastWeek)}`);
        console.log(`  ${colors_1.c.dim(`${values.reduce((a, b) => a + b, 0)} commits across ${values.length} weeks`)}`);
        console.log();
    }
}
//# sourceMappingURL=stats.js.map