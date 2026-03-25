import { getLog, getTotalCommitCount, getFirstCommitDate, getCurrentBranch } from '../git';
import { c, barChart, heatColor, sparkline } from '../colors';
import Table from 'cli-table3';
import { OutputFormat } from '../formatters';

export function statsCommand(opts: {
  since?: string;
  until?: string;
  format?: OutputFormat;
}): void {
  const commits = getLog({ since: opts.since, until: opts.until });

  if (commits.length === 0) {
    console.log(c.dim('No commits found.'));
    return;
  }

  if (opts.format === 'json') {
    console.log(JSON.stringify(buildStatsData(commits), null, 2));
    return;
  }

  const totalCount = getTotalCommitCount();
  const firstDate = getFirstCommitDate();
  const branch = getCurrentBranch();

  // Header
  console.log(c.header('\n  Repository Statistics\n'));
  console.log(`  ${c.dim('Branch:')}      ${c.branch(branch)}`);
  console.log(`  ${c.dim('Total:')}       ${c.success(String(totalCount))} commits`);
  console.log(`  ${c.dim('Analyzed:')}    ${c.info(String(commits.length))} commits`);
  if (firstDate) {
    console.log(`  ${c.dim('First:')}       ${c.date(new Date(firstDate).toLocaleDateString())}`);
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

function buildStatsData(commits: any[]) {
  const authorMap = new Map<string, number>();
  const dayMap = new Map<number, number>();
  const hourMap = new Map<number, number>();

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

function printAuthorStats(commits: any[]): void {
  const authorMap = new Map<string, number>();
  commits.forEach(commit => {
    authorMap.set(commit.author, (authorMap.get(commit.author) || 0) + 1);
  });

  const sorted = Array.from(authorMap.entries()).sort((a, b) => b[1] - a[1]);
  const maxCount = sorted[0][1];

  console.log(c.header('  Commits by Author\n'));

  const table = new Table({
    head: [c.header('Author'), c.header('Commits'), c.header('%'), c.header('Activity')],
    colWidths: [30, 10, 8, 45],
    style: { head: [], border: ['gray'] },
  });

  sorted.slice(0, 15).forEach(([author, count]) => {
    const pct = ((count / commits.length) * 100).toFixed(1);
    table.push([
      c.author(author),
      String(count),
      c.dim(`${pct}%`),
      barChart(count, maxCount, 40),
    ]);
  });

  console.log(table.toString());
  console.log();
}

function printDayOfWeekStats(commits: any[]): void {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dayCounts = new Array(7).fill(0);

  commits.forEach(commit => {
    const d = new Date(commit.date);
    dayCounts[d.getDay()]++;
  });

  const maxDay = Math.max(...dayCounts);

  console.log(c.header('  Commits by Day of Week\n'));

  days.forEach((day, i) => {
    const count = dayCounts[i];
    const bar = barChart(count, maxDay, 30);
    const countStr = String(count).padStart(5);
    console.log(`  ${c.info(day)} ${c.dim(countStr)} ${bar}`);
  });

  console.log();
}

function printHourHeatmap(commits: any[]): void {
  const hourCounts = new Array(24).fill(0);

  commits.forEach(commit => {
    const d = new Date(commit.date);
    hourCounts[d.getHours()]++;
  });

  const maxHour = Math.max(...hourCounts);

  console.log(c.header('  Commit Heatmap by Hour\n'));

  // Hour labels
  let hourLabels = '  ';
  for (let h = 0; h < 24; h++) {
    hourLabels += String(h).padStart(2) + ' ';
  }
  console.log(c.dim(hourLabels));

  // Heatmap row
  let heatRow = '  ';
  for (let h = 0; h < 24; h++) {
    heatRow += ' ' + heatColor(hourCounts[h], maxHour) + ' ';
  }
  console.log(heatRow);

  // Count row
  let countRow = '  ';
  for (let h = 0; h < 24; h++) {
    countRow += c.dim(String(hourCounts[h]).padStart(2)) + ' ';
  }
  console.log(countRow);

  console.log();
  console.log(`  ${c.dim('Legend:')} ${heatColor(0, 1)} low  ${heatColor(1, 4)} ${heatColor(2, 4)} ${heatColor(3, 4)} ${heatColor(4, 4)} high`);
  console.log();
}

function printWeeklyActivity(commits: any[]): void {
  if (commits.length === 0) return;

  // Group by week
  const weekMap = new Map<string, number>();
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
    console.log(c.header('  Weekly Activity Sparkline\n'));
    const spark = sparkline(values.slice(-52)); // last 52 weeks
    const firstWeek = sortedWeeks[Math.max(0, sortedWeeks.length - 52)][0];
    const lastWeek = sortedWeeks[sortedWeeks.length - 1][0];
    console.log(`  ${c.dim(firstWeek)} ${spark} ${c.dim(lastWeek)}`);
    console.log(`  ${c.dim(`${values.reduce((a, b) => a + b, 0)} commits across ${values.length} weeks`)}`);
    console.log();
  }
}
