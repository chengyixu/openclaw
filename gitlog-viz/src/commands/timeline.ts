import { getLog } from '../git';
import { c, barChart, sparkline } from '../colors';
import { OutputFormat } from '../formatters';

export function timelineCommand(opts: {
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
    console.log(JSON.stringify(buildTimelineData(commits), null, 2));
    return;
  }

  console.log(c.header('\n  Commit Timeline\n'));

  // Group by month
  const monthMap = new Map<string, typeof commits>();
  commits.forEach(commit => {
    const d = new Date(commit.date);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    if (!monthMap.has(key)) monthMap.set(key, []);
    monthMap.get(key)!.push(commit);
  });

  const sortedMonths = Array.from(monthMap.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  const maxMonthCount = Math.max(...sortedMonths.map(m => m[1].length));

  // Print timeline
  sortedMonths.forEach(([month, monthCommits]) => {
    const bar = barChart(monthCommits.length, maxMonthCount, 35);
    const count = String(monthCommits.length).padStart(5);
    const authors = new Set(monthCommits.map(c => c.author)).size;

    console.log(`  ${c.date(month)} ${c.dim(count)} ${bar} ${c.dim(`(${authors} author${authors !== 1 ? 's' : ''})`)}`);
  });

  console.log();

  // Daily breakdown for recent month
  const lastMonth = sortedMonths[sortedMonths.length - 1];
  if (lastMonth) {
    printDailyBreakdown(lastMonth[0], lastMonth[1]);
  }

  // Summary sparkline
  const monthCounts = sortedMonths.map(m => m[1].length);
  if (monthCounts.length > 1) {
    console.log(c.header('  Monthly Trend\n'));
    const spark = sparkline(monthCounts);
    console.log(`  ${c.dim(sortedMonths[0][0])} ${spark} ${c.dim(sortedMonths[sortedMonths.length - 1][0])}`);
    console.log();
  }
}

function printDailyBreakdown(month: string, commits: any[]): void {
  console.log(c.header(`\n  Daily Detail for ${month}\n`));

  const dayMap = new Map<string, number>();
  commits.forEach(commit => {
    const d = new Date(commit.date);
    const key = d.toISOString().slice(0, 10);
    dayMap.set(key, (dayMap.get(key) || 0) + 1);
  });

  const sortedDays = Array.from(dayMap.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  const maxDay = Math.max(...sortedDays.map(d => d[1]));

  // Calendar-style view
  const daysOfWeek = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  sortedDays.forEach(([day, count]) => {
    const d = new Date(day);
    const dow = daysOfWeek[d.getDay()];
    const bar = barChart(count, maxDay, 25);
    const countStr = String(count).padStart(3);
    console.log(`  ${c.dim(dow)} ${c.date(day)} ${c.dim(countStr)} ${bar}`);
  });

  console.log();
}

function buildTimelineData(commits: any[]) {
  const monthMap = new Map<string, number>();
  commits.forEach(commit => {
    const d = new Date(commit.date);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    monthMap.set(key, (monthMap.get(key) || 0) + 1);
  });

  return {
    totalCommits: commits.length,
    dateRange: {
      from: commits[commits.length - 1]?.date,
      to: commits[0]?.date,
    },
    byMonth: Object.fromEntries(monthMap),
  };
}
