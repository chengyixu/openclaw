#!/usr/bin/env node

import { Command } from 'commander';
import {
  listBranches,
  getMergedBranches,
  deleteBranch,
  getDefaultBranch,
  getCurrentBranch,
  renameBranch,
  getAheadBehind,
  getBranchLastCommit,
  createBranch,
  switchBranch,
} from './git';
import { getIssue, branchNameFromIssue } from './github';
import { colors, padRight, truncate } from './format';
import * as readline from 'readline';

const program = new Command();

program
  .name('gitbranch')
  .description('Better git branch management')
  .version('1.0.0');

// ─── LIST ───────────────────────────────────────────────────────────────────
program
  .command('list')
  .description('List branches sorted by last commit date with age')
  .option('-a, --all', 'Include remote branches')
  .action((opts) => {
    const branches = listBranches(opts.all);
    if (branches.length === 0) {
      console.log(colors.yellow('No branches found.'));
      return;
    }

    const maxName = Math.min(
      Math.max(...branches.map((b) => b.name.length)),
      50
    );

    console.log(
      colors.bold(
        `${padRight('BRANCH', maxName + 2)}  ${'AGE'.padEnd(22)}  AUTHOR`
      )
    );
    console.log(colors.dim('─'.repeat(maxName + 2 + 24 + 20)));

    for (const b of branches) {
      const marker = b.isCurrent ? colors.green('* ') : '  ';
      const name = b.isCurrent
        ? colors.green(truncate(b.name, maxName))
        : colors.cyan(truncate(b.name, maxName));
      const age = colors.yellow(b.lastCommitRelative);
      const author = colors.dim(b.lastAuthor);
      console.log(
        `${marker}${padRight(b.name, maxName)}  ${padRight(b.lastCommitRelative, 22)}  ${b.lastAuthor}`
      );
    }
    console.log(colors.dim(`\n${branches.length} branches total`));
  });

// ─── CLEAN ──────────────────────────────────────────────────────────────────
program
  .command('clean')
  .description('Delete branches already merged to the default branch')
  .option('-f, --force', 'Force delete without confirmation')
  .option('--base <branch>', 'Base branch to check against (default: auto-detect)')
  .action((opts) => {
    const baseBranch = opts.base || getDefaultBranch();
    const current = getCurrentBranch();
    const merged = getMergedBranches(baseBranch).filter(
      (b) => b !== current && b !== 'main' && b !== 'master' && b !== 'develop'
    );

    if (merged.length === 0) {
      console.log(colors.green('No merged branches to clean up.'));
      return;
    }

    console.log(
      colors.bold(`Found ${merged.length} merged branch(es) (base: ${baseBranch}):`)
    );
    for (const b of merged) {
      console.log(`  ${colors.red('×')} ${b}`);
    }

    if (opts.force) {
      for (const b of merged) {
        try {
          deleteBranch(b);
          console.log(colors.green(`  Deleted: ${b}`));
        } catch (err: any) {
          console.log(colors.red(`  Failed to delete ${b}: ${err.message}`));
        }
      }
    } else {
      const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
      });
      rl.question(
        colors.yellow('\nDelete these branches? (y/N) '),
        (answer) => {
          rl.close();
          if (answer.toLowerCase() === 'y') {
            for (const b of merged) {
              try {
                deleteBranch(b);
                console.log(colors.green(`  Deleted: ${b}`));
              } catch (err: any) {
                console.log(
                  colors.red(`  Failed to delete ${b}: ${err.message}`)
                );
              }
            }
          } else {
            console.log('Aborted.');
          }
        }
      );
    }
  });

// ─── SEARCH ─────────────────────────────────────────────────────────────────
program
  .command('search <pattern>')
  .description('Find branches by name pattern')
  .option('-a, --all', 'Include remote branches')
  .action((pattern, opts) => {
    const branches = listBranches(opts.all);
    const regex = new RegExp(pattern, 'i');
    const matches = branches.filter((b) => regex.test(b.name));

    if (matches.length === 0) {
      console.log(colors.yellow(`No branches matching "${pattern}"`));
      return;
    }

    console.log(colors.bold(`Branches matching "${pattern}":\n`));
    for (const b of matches) {
      const marker = b.isCurrent ? colors.green('* ') : '  ';
      console.log(
        `${marker}${colors.cyan(b.name)}  ${colors.dim(b.lastCommitRelative)}  ${colors.dim(b.lastAuthor)}`
      );
    }
    console.log(colors.dim(`\n${matches.length} match(es)`));
  });

// ─── RECENT ─────────────────────────────────────────────────────────────────
program
  .command('recent')
  .description('Show 10 most recent branches and optionally switch to one')
  .option('-n, --count <n>', 'Number of branches to show', '10')
  .option('-s, --switch', 'Prompt to switch to a branch')
  .action((opts) => {
    const count = parseInt(opts.count, 10) || 10;
    const branches = listBranches().slice(0, count);

    if (branches.length === 0) {
      console.log(colors.yellow('No branches found.'));
      return;
    }

    console.log(colors.bold('Recent branches:\n'));
    branches.forEach((b, i) => {
      const marker = b.isCurrent ? colors.green('* ') : '  ';
      const num = colors.dim(`[${i + 1}]`);
      console.log(
        `${marker}${num} ${colors.cyan(b.name)}  ${colors.dim(b.lastCommitRelative)}`
      );
    });

    if (opts.switch) {
      const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
      });
      rl.question(
        colors.yellow(`\nSwitch to branch (1-${branches.length}): `),
        (answer) => {
          rl.close();
          const idx = parseInt(answer, 10) - 1;
          if (idx >= 0 && idx < branches.length) {
            try {
              switchBranch(branches[idx].name);
              console.log(
                colors.green(`Switched to ${branches[idx].name}`)
              );
            } catch (err: any) {
              console.error(colors.red(err.message));
              process.exit(1);
            }
          } else {
            console.log('Invalid selection.');
          }
        }
      );
    }
  });

// ─── RENAME ─────────────────────────────────────────────────────────────────
program
  .command('rename <old-name> <new-name>')
  .description('Rename a branch')
  .action((oldName, newName) => {
    try {
      renameBranch(oldName, newName);
      console.log(
        colors.green(`Renamed: ${oldName} → ${newName}`)
      );
    } catch (err: any) {
      console.error(colors.red(err.message));
      process.exit(1);
    }
  });

// ─── INFO ───────────────────────────────────────────────────────────────────
program
  .command('info [branch]')
  .description('Show detailed info about a branch (commits ahead/behind, last author)')
  .option('--base <branch>', 'Base branch to compare against')
  .action((branch, opts) => {
    const targetBranch = branch || getCurrentBranch();
    const baseBranch = opts.base || getDefaultBranch();

    const { ahead, behind } = getAheadBehind(targetBranch, baseBranch);
    const lastCommit = getBranchLastCommit(targetBranch);

    console.log(colors.bold(`\nBranch: ${colors.cyan(targetBranch)}\n`));
    console.log(`  Base:           ${baseBranch}`);
    console.log(
      `  Ahead:          ${colors.green(String(ahead))} commit(s)`
    );
    console.log(
      `  Behind:         ${colors.red(String(behind))} commit(s)`
    );
    console.log(`  Last author:    ${lastCommit.author}`);
    console.log(`  Last commit:    ${lastCommit.date}`);
    console.log(`  Message:        ${lastCommit.message}`);
    console.log(`  SHA:            ${colors.dim(lastCommit.hash)}`);
    console.log();
  });

// ─── STALE ──────────────────────────────────────────────────────────────────
program
  .command('stale')
  .description('Show branches not updated in 30+ days')
  .option('-d, --days <n>', 'Number of days threshold', '30')
  .option('-a, --all', 'Include remote branches')
  .action((opts) => {
    const days = parseInt(opts.days, 10) || 30;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);

    const branches = listBranches(opts.all);
    const stale = branches.filter((b) => b.lastCommitDate < cutoff);

    if (stale.length === 0) {
      console.log(
        colors.green(`No branches older than ${days} days.`)
      );
      return;
    }

    console.log(
      colors.bold(`Stale branches (>${days} days):\n`)
    );
    for (const b of stale) {
      const marker = b.isCurrent ? colors.green('* ') : '  ';
      console.log(
        `${marker}${colors.red(b.name)}  ${colors.dim(b.lastCommitRelative)}  ${colors.dim(b.lastAuthor)}`
      );
    }
    console.log(
      colors.dim(`\n${stale.length} stale branch(es)`)
    );
  });

// ─── CREATE (from issue) ────────────────────────────────────────────────────
program
  .command('create')
  .description('Create a branch, optionally from a GitHub issue')
  .option('-i, --issue <number>', 'GitHub issue number')
  .option('-n, --name <name>', 'Branch name (used if no issue)')
  .option('--base <branch>', 'Start point for the new branch')
  .action((opts) => {
    let branchName: string;

    if (opts.issue) {
      const issueNum = parseInt(opts.issue, 10);
      if (isNaN(issueNum)) {
        console.error(colors.red('Issue number must be a number.'));
        process.exit(1);
      }
      console.log(colors.dim(`Fetching issue #${issueNum}...`));
      const issue = getIssue(issueNum);
      branchName = branchNameFromIssue(issue);
      console.log(
        colors.dim(`Issue: ${issue.title}`)
      );
    } else if (opts.name) {
      branchName = opts.name;
    } else {
      console.error(
        colors.red('Provide --issue <number> or --name <name>')
      );
      process.exit(1);
    }

    try {
      createBranch(branchName, opts.base);
      console.log(
        colors.green(`Created and switched to: ${branchName}`)
      );
    } catch (err: any) {
      console.error(colors.red(err.message));
      process.exit(1);
    }
  });

program.parse(process.argv);

// Show help if no command given
if (!process.argv.slice(2).length) {
  program.outputHelp();
}
