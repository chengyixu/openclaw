import chalk from 'chalk';
import { CommitInfo } from './git';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface HeatmapCell {
  date: string;
  count: number;
  dayOfWeek: number;
  weekIndex: number;
}

function getColor(count: number, max: number): string {
  if (count === 0) return chalk.gray('\u2591');
  const ratio = count / max;
  if (ratio <= 0.25) return chalk.green('\u2593');
  if (ratio <= 0.5) return chalk.greenBright('\u2593');
  if (ratio <= 0.75) return chalk.yellowBright('\u2588');
  return chalk.redBright('\u2588');
}

export function renderHeatmap(commits: CommitInfo[]): string {
  if (commits.length === 0) {
    return chalk.yellow('No commits found in the specified range.');
  }

  // Count commits per day
  const dayCounts = new Map<string, number>();
  for (const c of commits) {
    const key = c.date.toISOString().slice(0, 10);
    dayCounts.set(key, (dayCounts.get(key) || 0) + 1);
  }

  // Determine date range: last 52 weeks or from earliest commit
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  // Go back to nearest Sunday for alignment
  const endDate = new Date(today);

  // Start 52 weeks ago from the nearest future Sunday
  const daysUntilSunday = (7 - endDate.getDay()) % 7;
  const endSunday = new Date(endDate);
  endSunday.setDate(endSunday.getDate() + daysUntilSunday);

  const startDate = new Date(endSunday);
  startDate.setDate(startDate.getDate() - 52 * 7);

  // Build grid
  const cells: HeatmapCell[] = [];
  const d = new Date(startDate);
  let weekIndex = 0;
  let lastWeekStart = startDate.getDay();

  while (d <= endDate) {
    const key = d.toISOString().slice(0, 10);
    const dayOfWeek = d.getDay();

    cells.push({
      date: key,
      count: dayCounts.get(key) || 0,
      dayOfWeek,
      weekIndex,
    });

    d.setDate(d.getDate() + 1);
    if (d.getDay() === 0) weekIndex++;
  }

  const maxCount = Math.max(1, ...cells.map((c) => c.count));
  const totalWeeks = weekIndex + 1;

  // Build the grid rows (7 days)
  const output: string[] = [];
  output.push('');
  output.push(
    chalk.bold.cyan(
      '  Commit Activity Heatmap (last 52 weeks)'
    )
  );
  output.push('');

  // Month labels
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  let monthRow = '     ';
  let lastMonth = -1;
  for (let w = 0; w < totalWeeks; w++) {
    const cell = cells.find((c) => c.weekIndex === w && c.dayOfWeek === 0);
    if (cell) {
      const month = new Date(cell.date).getMonth();
      if (month !== lastMonth) {
        monthRow += months[month] + ' ';
        lastMonth = month;
      } else {
        monthRow += '  ';
      }
    } else {
      monthRow += '  ';
    }
  }
  output.push(chalk.gray(monthRow));

  // Render each day row
  for (let day = 0; day < 7; day++) {
    const label = day % 2 === 1 ? DAYS[day] + ' ' : '    ';
    let row = ' ' + label;

    for (let w = 0; w < totalWeeks; w++) {
      const cell = cells.find(
        (c) => c.weekIndex === w && c.dayOfWeek === day
      );
      if (cell) {
        row += getColor(cell.count, maxCount) + ' ';
      } else {
        row += '  ';
      }
    }

    output.push(row);
  }

  output.push('');

  // Legend
  output.push(
    '  ' +
      chalk.gray('Less ') +
      chalk.gray('\u2591') +
      ' ' +
      chalk.green('\u2593') +
      ' ' +
      chalk.greenBright('\u2593') +
      ' ' +
      chalk.yellowBright('\u2588') +
      ' ' +
      chalk.redBright('\u2588') +
      chalk.gray(' More')
  );

  // Summary
  const totalCommits = commits.length;
  const activeDays = dayCounts.size;
  const avgPerDay = activeDays > 0 ? (totalCommits / activeDays).toFixed(1) : '0';

  output.push('');
  output.push(
    `  ${chalk.bold(totalCommits.toString())} commits across ${chalk.bold(
      activeDays.toString()
    )} active days (avg ${chalk.bold(avgPerDay)}/day)`
  );
  output.push('');

  return output.join('\n');
}
