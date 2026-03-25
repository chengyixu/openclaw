#!/usr/bin/env node
import { program } from 'commander';
import chalk from 'chalk';
import { execSync } from 'node:child_process';

function git(cmd) {
  return execSync(`git ${cmd}`, { encoding: 'utf-8', timeout: 10000 }).trim();
}

program.name('gitstats').version('1.0.0');

program.command('summary').description('Repository summary')
  .option('--json', 'JSON output')
  .action((options) => {
    const totalCommits = parseInt(git('rev-list --count HEAD'));
    const contributors = git('shortlog -sn HEAD').split('\n').length;
    const firstCommit = git('log --reverse --format=%aI HEAD | head -1');
    const latestCommit = git('log -1 --format=%aI HEAD');
    const branches = git('branch -a').split('\n').length;
    const tags = git('tag').split('\n').filter(Boolean).length;
    const filesTracked = parseInt(git('ls-files | wc -l'));

    const data = { totalCommits, contributors, branches, tags, filesTracked, firstCommit: firstCommit.slice(0, 10), latestCommit: latestCommit.slice(0, 10) };
    if (options.json) { console.log(JSON.stringify(data, null, 2)); return; }

    console.log(chalk.bold('\n  Repository Summary\n'));
    console.log(`  Commits:      ${chalk.cyan(totalCommits)}`);
    console.log(`  Contributors: ${chalk.cyan(contributors)}`);
    console.log(`  Branches:     ${chalk.cyan(branches)}`);
    console.log(`  Tags:         ${chalk.cyan(tags)}`);
    console.log(`  Files:        ${chalk.cyan(filesTracked)}`);
    console.log(`  First commit: ${chalk.gray(data.firstCommit)}`);
    console.log(`  Latest:       ${chalk.gray(data.latestCommit)}`);
    console.log();
  });

program.command('authors').description('Show top contributors')
  .option('-n, --limit <n>', 'Max authors', parseInt, 10)
  .option('--json', 'JSON output')
  .action((options) => {
    const log = git('shortlog -sn HEAD');
    const authors = log.split('\n').slice(0, options.limit).map(line => {
      const match = line.trim().match(/^(\d+)\s+(.+)/);
      return match ? { commits: parseInt(match[1]), name: match[2] } : null;
    }).filter(Boolean);

    if (options.json) { console.log(JSON.stringify(authors, null, 2)); return; }

    console.log(chalk.bold('\n  Top Contributors\n'));
    const maxCommits = authors[0]?.commits || 1;
    for (const a of authors) {
      const bar = '█'.repeat(Math.round(a.commits / maxCommits * 20));
      console.log(`  ${chalk.cyan(a.name.padEnd(25))} ${chalk.green(bar)} ${a.commits}`);
    }
    console.log();
  });

program.command('activity').description('Commit activity by day of week and hour')
  .option('--json', 'JSON output')
  .action((options) => {
    const log = git('log --format="%aI" HEAD');
    const days = { Mon: 0, Tue: 0, Wed: 0, Thu: 0, Fri: 0, Sat: 0, Sun: 0 };
    const hours = Array(24).fill(0);

    for (const line of log.split('\n')) {
      if (!line) continue;
      const d = new Date(line);
      const dayName = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()];
      days[dayName]++;
      hours[d.getHours()]++;
    }

    if (options.json) { console.log(JSON.stringify({ days, hours }, null, 2)); return; }

    console.log(chalk.bold('\n  Commits by Day\n'));
    const maxDay = Math.max(...Object.values(days));
    for (const [day, count] of Object.entries(days)) {
      const bar = '█'.repeat(Math.round(count / maxDay * 20));
      console.log(`  ${chalk.cyan(day)} ${chalk.green(bar)} ${count}`);
    }

    console.log(chalk.bold('\n  Commits by Hour\n'));
    const maxHour = Math.max(...hours);
    for (let h = 0; h < 24; h++) {
      if (hours[h] === 0) continue;
      const bar = '█'.repeat(Math.round(hours[h] / maxHour * 15));
      console.log(`  ${chalk.cyan(String(h).padStart(2, '0'))}:00 ${chalk.green(bar)} ${hours[h]}`);
    }
    console.log();
  });

program.command('churn').description('Most frequently changed files')
  .option('-n, --limit <n>', 'Max files', parseInt, 10)
  .option('--json', 'JSON output')
  .action((options) => {
    const log = git(`log --name-only --pretty=format: HEAD | sort | uniq -c | sort -rn | head -${options.limit}`);
    const files = log.split('\n').map(line => {
      const match = line.trim().match(/^(\d+)\s+(.+)/);
      return match ? { changes: parseInt(match[1]), file: match[2] } : null;
    }).filter(Boolean);

    if (options.json) { console.log(JSON.stringify(files, null, 2)); return; }

    console.log(chalk.bold('\n  Most Changed Files\n'));
    for (const f of files) {
      console.log(`  ${chalk.yellow(String(f.changes).padStart(4))} changes  ${f.file}`);
    }
    console.log();
  });

program.parse();
