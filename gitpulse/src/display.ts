import chalk from "chalk";
import { PulseReport } from "./analysis";

function bar(value: number, max: number, width = 20): string {
  const filled = Math.round((value / max) * width);
  const empty = width - filled;
  const color =
    value / max > 0.7 ? chalk.green : value / max > 0.4 ? chalk.yellow : chalk.red;
  return color("\u2588".repeat(filled)) + chalk.gray("\u2591".repeat(empty));
}

function formatHours(hours: number | null): string {
  if (hours === null) return chalk.gray("N/A");
  if (hours < 1) return chalk.green(`${Math.round(hours * 60)}m`);
  if (hours < 24) return chalk.green(`${Math.round(hours)}h`);
  if (hours < 72) return chalk.yellow(`${Math.round(hours / 24)}d`);
  return chalk.red(`${Math.round(hours / 24)}d`);
}

export function displayReport(report: PulseReport): void {
  const { repo, activity, busFactor, health, dependencies, verdict, verdictEmoji } =
    report;

  const line = chalk.gray("\u2500".repeat(56));

  console.log();
  console.log(
    chalk.bold.white(`  ${verdictEmoji}  ${repo.full_name}`) +
      chalk.gray(` \u2014 ${verdict}`)
  );
  console.log(line);

  // Quick stats
  console.log(
    chalk.gray("  \u2B50 ") +
      chalk.white(repo.stargazers_count.toLocaleString()) +
      chalk.gray("  \u{1F534} ") +
      chalk.white(repo.forks_count.toLocaleString()) +
      chalk.gray("  \u{1F441} ") +
      chalk.white((repo.subscribers_count || 0).toLocaleString()) +
      chalk.gray("  \u{1F4CB} ") +
      chalk.white(repo.open_issues_count.toLocaleString() + " open issues")
  );
  if (repo.description) {
    console.log(chalk.gray("  ") + chalk.italic(repo.description));
  }
  console.log();

  // Activity
  console.log(chalk.bold.cyan("  ACTIVITY (last 30 days)"));
  console.log(
    chalk.gray("  Score:        ") +
      bar(activity.activityScore, 100) +
      chalk.white(` ${activity.activityScore}/100`)
  );
  console.log(
    chalk.gray("  Commits:      ") +
      chalk.white(`${activity.commits30d}`) +
      chalk.gray(` (${activity.commits7d} in last 7d)`)
  );
  console.log(
    chalk.gray("  PRs opened:   ") + chalk.white(`${activity.prsOpened30d}`)
  );
  console.log(
    chalk.gray("  PRs merged:   ") + chalk.white(`${activity.prsMerged30d}`)
  );
  console.log(
    chalk.gray("  Issues opened: ") + chalk.white(`${activity.issuesOpened30d}`)
  );
  console.log(
    chalk.gray("  Issues closed: ") + chalk.white(`${activity.issuesClosed30d}`)
  );
  console.log();

  // Bus Factor
  console.log(chalk.bold.cyan("  BUS FACTOR"));
  const bfColor =
    busFactor.busFactor >= 5
      ? chalk.green
      : busFactor.busFactor >= 3
        ? chalk.yellow
        : chalk.red;
  console.log(
    chalk.gray("  Bus factor:   ") +
      bfColor(`${busFactor.busFactor}`) +
      chalk.gray(` (${busFactor.totalContributors} total contributors)`)
  );
  if (busFactor.busFactor <= 2) {
    console.log(
      chalk.gray("  ") +
        chalk.red("\u26A0 High risk: very few people do most of the work")
    );
  }
  if (busFactor.topContributors.length > 0) {
    console.log(chalk.gray("  Top contributors (80% of commits):"));
    for (const c of busFactor.topContributors) {
      console.log(chalk.gray("    \u2022 ") + chalk.white(`@${c.login}`) + chalk.gray(` ${c.percentage}%`));
    }
  }
  console.log();

  // Health
  console.log(chalk.bold.cyan("  HEALTH METRICS"));
  console.log(
    chalk.gray("  First response: ") +
      formatHours(health.medianFirstResponseHours) +
      chalk.gray(" (median estimate)")
  );
  console.log(
    chalk.gray("  PR merge time:  ") +
      formatHours(health.medianPRMergeHours) +
      chalk.gray(" (median)")
  );
  console.log(
    chalk.gray("  Issue close %:  ") +
      (health.issueCloseRate >= 60
        ? chalk.green(`${health.issueCloseRate}%`)
        : health.issueCloseRate >= 30
          ? chalk.yellow(`${health.issueCloseRate}%`)
          : chalk.red(`${health.issueCloseRate}%`))
  );
  if (!health.hasIssuesEnabled) {
    console.log(chalk.gray("  ") + chalk.yellow("Issues are disabled on this repo"));
  }
  console.log();

  // Dependencies
  console.log(chalk.bold.cyan("  DEPENDENCIES"));
  console.log(chalk.gray("  ") + chalk.white(dependencies.note));
  console.log();

  // Last push
  const daysSinceLastPush = Math.round(
    (Date.now() - new Date(repo.pushed_at).getTime()) / (1000 * 60 * 60 * 24)
  );
  console.log(
    chalk.gray("  Last push: ") +
      (daysSinceLastPush < 7
        ? chalk.green(`${daysSinceLastPush}d ago`)
        : daysSinceLastPush < 30
          ? chalk.yellow(`${daysSinceLastPush}d ago`)
          : chalk.red(`${daysSinceLastPush}d ago`))
  );

  // License
  if (repo.license) {
    console.log(chalk.gray("  License:   ") + chalk.white(repo.license.spdx_id));
  }

  console.log(line);
  console.log(
    chalk.bold(`  VERDICT: ${verdictEmoji}  ${verdict}`)
  );
  console.log(line);
  console.log();

  // Token hint
  if (!process.env.GITHUB_TOKEN && !process.env.GH_TOKEN) {
    console.log(
      chalk.gray(
        "  Tip: Set GITHUB_TOKEN env var for higher API rate limits (60/hr -> 5000/hr)"
      )
    );
    console.log();
  }
}

export function displayCompact(report: PulseReport): void {
  const { repo, activity, busFactor, verdict, verdictEmoji } = report;
  console.log(
    `${verdictEmoji} ${repo.full_name}: ${verdict} | Activity: ${activity.activityScore}/100 | Bus factor: ${busFactor.busFactor} | Stars: ${repo.stargazers_count}`
  );
}
