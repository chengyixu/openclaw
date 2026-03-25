import chalk from 'chalk';
import { CommitInfo, FileChurn } from './git';

export interface AuthorStats {
  name: string;
  email: string;
  commits: number;
  insertions: number;
  deletions: number;
  filesChanged: number;
  firstCommit: Date;
  lastCommit: Date;
}

export interface ActivityStats {
  hourly: number[];
  daily: number[];
  hourlyPeak: number;
  dailyPeak: number;
}

export function getAuthorStats(commits: CommitInfo[]): AuthorStats[] {
  const authorMap = new Map<string, AuthorStats>();

  for (const c of commits) {
    const key = c.email.toLowerCase();
    if (authorMap.has(key)) {
      const a = authorMap.get(key)!;
      a.commits++;
      a.insertions += c.insertions;
      a.deletions += c.deletions;
      a.filesChanged += c.filesChanged;
      if (c.date < a.firstCommit) a.firstCommit = c.date;
      if (c.date > a.lastCommit) a.lastCommit = c.date;
    } else {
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

export function getActivityStats(commits: CommitInfo[]): ActivityStats {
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

export function renderAuthorsTable(authors: AuthorStats[]): string {
  if (authors.length === 0) {
    return chalk.yellow('No commit authors found.');
  }

  const lines: string[] = [];
  lines.push('');
  lines.push(chalk.bold.cyan('  Top Contributors'));
  lines.push('');

  // Header
  const header =
    chalk.gray('  # ') +
    chalk.bold('Author'.padEnd(25)) +
    chalk.bold('Commits'.padStart(10)) +
    chalk.bold('++'.padStart(10)) +
    chalk.bold('--'.padStart(10)) +
    chalk.bold('Files'.padStart(10));
  lines.push(header);
  lines.push(chalk.gray('  ' + '\u2500'.repeat(75)));

  const top = authors.slice(0, 20);
  for (let i = 0; i < top.length; i++) {
    const a = top[i];
    const rank = chalk.gray((i + 1).toString().padStart(2) + ' ');
    const name = a.name.length > 24 ? a.name.slice(0, 22) + '..' : a.name;

    const bar = renderMiniBar(a.commits, authors[0].commits, 8);

    const line =
      '  ' +
      rank +
      chalk.white(name.padEnd(25)) +
      chalk.cyan(a.commits.toString().padStart(8)) +
      ' ' +
      bar +
      chalk.green((' +' + a.insertions).padStart(10)) +
      chalk.red((' -' + a.deletions).padStart(10)) +
      chalk.yellow(a.filesChanged.toString().padStart(10));
    lines.push(line);
  }

  if (authors.length > 20) {
    lines.push(chalk.gray(`  ... and ${authors.length - 20} more`));
  }

  lines.push('');
  return lines.join('\n');
}

export function renderActivity(stats: ActivityStats): string {
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const lines: string[] = [];

  lines.push('');
  lines.push(chalk.bold.cyan('  Commit Activity by Hour'));
  lines.push('');

  const maxHourly = Math.max(1, ...stats.hourly);
  for (let h = 0; h < 24; h++) {
    const count = stats.hourly[h];
    const barLen = Math.round((count / maxHourly) * 40);
    const bar = '\u2588'.repeat(barLen);
    const hour = h.toString().padStart(2, '0') + ':00';
    const isPeak = h === stats.hourlyPeak;

    let barColor = chalk.green;
    if (count / maxHourly > 0.75) barColor = chalk.redBright;
    else if (count / maxHourly > 0.5) barColor = chalk.yellowBright;
    else if (count / maxHourly > 0.25) barColor = chalk.greenBright;

    const label = isPeak ? chalk.bold.yellow('\u2605 ') : '  ';
    lines.push(
      `  ${chalk.gray(hour)} ${label}${barColor(bar)} ${chalk.gray(
        count.toString()
      )}`
    );
  }

  lines.push('');
  lines.push(chalk.bold.cyan('  Commit Activity by Day'));
  lines.push('');

  const maxDaily = Math.max(1, ...stats.daily);
  for (let d = 0; d < 7; d++) {
    const count = stats.daily[d];
    const barLen = Math.round((count / maxDaily) * 40);
    const bar = '\u2588'.repeat(barLen);
    const isPeak = d === stats.dailyPeak;

    let barColor = chalk.blue;
    if (count / maxDaily > 0.75) barColor = chalk.magentaBright;
    else if (count / maxDaily > 0.5) barColor = chalk.cyanBright;
    else if (count / maxDaily > 0.25) barColor = chalk.blueBright;

    const label = isPeak ? chalk.bold.yellow('\u2605 ') : '  ';
    lines.push(
      `  ${chalk.gray(DAYS[d])} ${label}${barColor(bar)} ${chalk.gray(
        count.toString()
      )}`
    );
  }

  lines.push('');
  return lines.join('\n');
}

export function renderChurn(files: FileChurn[], limit: number = 20): string {
  if (files.length === 0) {
    return chalk.yellow('No file changes found.');
  }

  const lines: string[] = [];
  lines.push('');
  lines.push(chalk.bold.cyan('  File Churn Analysis (most changed files)'));
  lines.push('');

  const header =
    chalk.gray('  # ') +
    chalk.bold('File'.padEnd(50)) +
    chalk.bold('Changes'.padStart(10)) +
    chalk.bold('++'.padStart(10)) +
    chalk.bold('--'.padStart(10)) +
    chalk.bold('Commits'.padStart(10));
  lines.push(header);
  lines.push(chalk.gray('  ' + '\u2500'.repeat(90)));

  const top = files.slice(0, limit);
  const maxChanges = top[0]?.changes || 1;

  for (let i = 0; i < top.length; i++) {
    const f = top[i];
    const rank = chalk.gray((i + 1).toString().padStart(2) + ' ');
    const name =
      f.file.length > 49 ? '..' + f.file.slice(f.file.length - 47) : f.file;

    const bar = renderMiniBar(f.changes, maxChanges, 6);

    const line =
      '  ' +
      rank +
      chalk.white(name.padEnd(50)) +
      chalk.yellow(f.changes.toString().padStart(8)) +
      ' ' +
      bar +
      chalk.green((' +' + f.insertions).padStart(10)) +
      chalk.red((' -' + f.deletions).padStart(10)) +
      chalk.cyan(f.commits.toString().padStart(10));
    lines.push(line);
  }

  if (files.length > limit) {
    lines.push(chalk.gray(`  ... and ${files.length - limit} more files`));
  }

  lines.push('');
  return lines.join('\n');
}

export function renderWordCloud(commits: CommitInfo[], limit: number = 30): string {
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

  const wordCounts = new Map<string, number>();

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
    return chalk.yellow('No words found in commit messages.');
  }

  const lines: string[] = [];
  lines.push('');
  lines.push(chalk.bold.cyan('  Commit Message Word Cloud'));
  lines.push('');

  const maxCount = sorted[0][1];
  const colors = [
    chalk.redBright,
    chalk.yellowBright,
    chalk.greenBright,
    chalk.cyanBright,
    chalk.blueBright,
    chalk.magentaBright,
    chalk.white,
    chalk.gray,
  ];

  for (let i = 0; i < sorted.length; i++) {
    const [word, count] = sorted[i];
    const barLen = Math.round((count / maxCount) * 30);
    const bar = '\u2588'.repeat(barLen);
    const colorIndex = Math.min(
      Math.floor((i / sorted.length) * colors.length),
      colors.length - 1
    );
    const colorFn = colors[colorIndex];

    lines.push(
      `  ${chalk.gray((i + 1).toString().padStart(3))} ${colorFn(
        word.padEnd(20)
      )} ${colorFn(bar)} ${chalk.gray(count.toString())}`
    );
  }

  lines.push('');
  return lines.join('\n');
}

export function renderCompare(
  rangeSpec: string,
  commits: CommitInfo[]
): string {
  const lines: string[] = [];
  lines.push('');
  lines.push(chalk.bold.cyan(`  Branch Comparison: ${rangeSpec}`));
  lines.push('');

  if (commits.length === 0) {
    lines.push(chalk.yellow('  No differences found in the specified range.'));
    lines.push('');
    return lines.join('\n');
  }

  const authors = getAuthorStats(commits);
  const totalInsertions = commits.reduce((s, c) => s + c.insertions, 0);
  const totalDeletions = commits.reduce((s, c) => s + c.deletions, 0);
  const totalFiles = commits.reduce((s, c) => s + c.filesChanged, 0);

  const firstDate = new Date(
    Math.min(...commits.map((c) => c.date.getTime()))
  );
  const lastDate = new Date(
    Math.max(...commits.map((c) => c.date.getTime()))
  );
  const daySpan = Math.max(
    1,
    Math.ceil(
      (lastDate.getTime() - firstDate.getTime()) / (1000 * 60 * 60 * 24)
    )
  );

  lines.push(`  ${chalk.bold('Commits:')}       ${chalk.cyan(commits.length.toString())}`);
  lines.push(`  ${chalk.bold('Authors:')}       ${chalk.cyan(authors.length.toString())}`);
  lines.push(
    `  ${chalk.bold('Insertions:')}    ${chalk.green('+' + totalInsertions)}`
  );
  lines.push(
    `  ${chalk.bold('Deletions:')}     ${chalk.red('-' + totalDeletions)}`
  );
  lines.push(
    `  ${chalk.bold('Files touched:')} ${chalk.yellow(totalFiles.toString())}`
  );
  lines.push(
    `  ${chalk.bold('Time span:')}     ${chalk.white(daySpan + ' days')} (${firstDate.toISOString().slice(0, 10)} to ${lastDate.toISOString().slice(0, 10)})`
  );
  lines.push(
    `  ${chalk.bold('Avg/day:')}       ${chalk.white(
      (commits.length / daySpan).toFixed(1)
    )} commits/day`
  );

  lines.push('');
  lines.push(chalk.bold('  Top contributors:'));
  for (let i = 0; i < Math.min(5, authors.length); i++) {
    const a = authors[i];
    lines.push(
      `    ${chalk.gray((i + 1) + '.')} ${chalk.white(a.name)} ${chalk.gray(
        '(' + a.commits + ' commits, '
      )}${chalk.green('+' + a.insertions)} ${chalk.red(
        '-' + a.deletions
      )}${chalk.gray(')')}`
    );
  }

  lines.push('');
  return lines.join('\n');
}

function renderMiniBar(value: number, max: number, width: number): string {
  const filled = Math.round((value / max) * width);
  return chalk.cyan('\u2588'.repeat(filled) + chalk.gray('\u2591'.repeat(width - filled)));
}
