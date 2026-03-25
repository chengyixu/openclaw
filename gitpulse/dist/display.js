"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.displayReport = displayReport;
exports.displayCompact = displayCompact;
const chalk_1 = __importDefault(require("chalk"));
function bar(value, max, width = 20) {
    const filled = Math.round((value / max) * width);
    const empty = width - filled;
    const color = value / max > 0.7 ? chalk_1.default.green : value / max > 0.4 ? chalk_1.default.yellow : chalk_1.default.red;
    return color("\u2588".repeat(filled)) + chalk_1.default.gray("\u2591".repeat(empty));
}
function formatHours(hours) {
    if (hours === null)
        return chalk_1.default.gray("N/A");
    if (hours < 1)
        return chalk_1.default.green(`${Math.round(hours * 60)}m`);
    if (hours < 24)
        return chalk_1.default.green(`${Math.round(hours)}h`);
    if (hours < 72)
        return chalk_1.default.yellow(`${Math.round(hours / 24)}d`);
    return chalk_1.default.red(`${Math.round(hours / 24)}d`);
}
function displayReport(report) {
    const { repo, activity, busFactor, health, dependencies, verdict, verdictEmoji } = report;
    const line = chalk_1.default.gray("\u2500".repeat(56));
    console.log();
    console.log(chalk_1.default.bold.white(`  ${verdictEmoji}  ${repo.full_name}`) +
        chalk_1.default.gray(` \u2014 ${verdict}`));
    console.log(line);
    // Quick stats
    console.log(chalk_1.default.gray("  \u2B50 ") +
        chalk_1.default.white(repo.stargazers_count.toLocaleString()) +
        chalk_1.default.gray("  \u{1F534} ") +
        chalk_1.default.white(repo.forks_count.toLocaleString()) +
        chalk_1.default.gray("  \u{1F441} ") +
        chalk_1.default.white((repo.subscribers_count || 0).toLocaleString()) +
        chalk_1.default.gray("  \u{1F4CB} ") +
        chalk_1.default.white(repo.open_issues_count.toLocaleString() + " open issues"));
    if (repo.description) {
        console.log(chalk_1.default.gray("  ") + chalk_1.default.italic(repo.description));
    }
    console.log();
    // Activity
    console.log(chalk_1.default.bold.cyan("  ACTIVITY (last 30 days)"));
    console.log(chalk_1.default.gray("  Score:        ") +
        bar(activity.activityScore, 100) +
        chalk_1.default.white(` ${activity.activityScore}/100`));
    console.log(chalk_1.default.gray("  Commits:      ") +
        chalk_1.default.white(`${activity.commits30d}`) +
        chalk_1.default.gray(` (${activity.commits7d} in last 7d)`));
    console.log(chalk_1.default.gray("  PRs opened:   ") + chalk_1.default.white(`${activity.prsOpened30d}`));
    console.log(chalk_1.default.gray("  PRs merged:   ") + chalk_1.default.white(`${activity.prsMerged30d}`));
    console.log(chalk_1.default.gray("  Issues opened: ") + chalk_1.default.white(`${activity.issuesOpened30d}`));
    console.log(chalk_1.default.gray("  Issues closed: ") + chalk_1.default.white(`${activity.issuesClosed30d}`));
    console.log();
    // Bus Factor
    console.log(chalk_1.default.bold.cyan("  BUS FACTOR"));
    const bfColor = busFactor.busFactor >= 5
        ? chalk_1.default.green
        : busFactor.busFactor >= 3
            ? chalk_1.default.yellow
            : chalk_1.default.red;
    console.log(chalk_1.default.gray("  Bus factor:   ") +
        bfColor(`${busFactor.busFactor}`) +
        chalk_1.default.gray(` (${busFactor.totalContributors} total contributors)`));
    if (busFactor.busFactor <= 2) {
        console.log(chalk_1.default.gray("  ") +
            chalk_1.default.red("\u26A0 High risk: very few people do most of the work"));
    }
    if (busFactor.topContributors.length > 0) {
        console.log(chalk_1.default.gray("  Top contributors (80% of commits):"));
        for (const c of busFactor.topContributors) {
            console.log(chalk_1.default.gray("    \u2022 ") + chalk_1.default.white(`@${c.login}`) + chalk_1.default.gray(` ${c.percentage}%`));
        }
    }
    console.log();
    // Health
    console.log(chalk_1.default.bold.cyan("  HEALTH METRICS"));
    console.log(chalk_1.default.gray("  First response: ") +
        formatHours(health.medianFirstResponseHours) +
        chalk_1.default.gray(" (median estimate)"));
    console.log(chalk_1.default.gray("  PR merge time:  ") +
        formatHours(health.medianPRMergeHours) +
        chalk_1.default.gray(" (median)"));
    console.log(chalk_1.default.gray("  Issue close %:  ") +
        (health.issueCloseRate >= 60
            ? chalk_1.default.green(`${health.issueCloseRate}%`)
            : health.issueCloseRate >= 30
                ? chalk_1.default.yellow(`${health.issueCloseRate}%`)
                : chalk_1.default.red(`${health.issueCloseRate}%`)));
    if (!health.hasIssuesEnabled) {
        console.log(chalk_1.default.gray("  ") + chalk_1.default.yellow("Issues are disabled on this repo"));
    }
    console.log();
    // Dependencies
    console.log(chalk_1.default.bold.cyan("  DEPENDENCIES"));
    console.log(chalk_1.default.gray("  ") + chalk_1.default.white(dependencies.note));
    console.log();
    // Last push
    const daysSinceLastPush = Math.round((Date.now() - new Date(repo.pushed_at).getTime()) / (1000 * 60 * 60 * 24));
    console.log(chalk_1.default.gray("  Last push: ") +
        (daysSinceLastPush < 7
            ? chalk_1.default.green(`${daysSinceLastPush}d ago`)
            : daysSinceLastPush < 30
                ? chalk_1.default.yellow(`${daysSinceLastPush}d ago`)
                : chalk_1.default.red(`${daysSinceLastPush}d ago`)));
    // License
    if (repo.license) {
        console.log(chalk_1.default.gray("  License:   ") + chalk_1.default.white(repo.license.spdx_id));
    }
    console.log(line);
    console.log(chalk_1.default.bold(`  VERDICT: ${verdictEmoji}  ${verdict}`));
    console.log(line);
    console.log();
    // Token hint
    if (!process.env.GITHUB_TOKEN && !process.env.GH_TOKEN) {
        console.log(chalk_1.default.gray("  Tip: Set GITHUB_TOKEN env var for higher API rate limits (60/hr -> 5000/hr)"));
        console.log();
    }
}
function displayCompact(report) {
    const { repo, activity, busFactor, verdict, verdictEmoji } = report;
    console.log(`${verdictEmoji} ${repo.full_name}: ${verdict} | Activity: ${activity.activityScore}/100 | Bus factor: ${busFactor.busFactor} | Stars: ${repo.stargazers_count}`);
}
//# sourceMappingURL=display.js.map