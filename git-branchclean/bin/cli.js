#!/usr/bin/env node

'use strict';

const { execSync, spawnSync } = require('child_process');
const { program } = require('commander');
const chalk = require('chalk');
const readline = require('readline');

const VERSION = '1.0.0';

program
  .name('git-branchclean')
  .version(VERSION)
  .description('Interactive cleanup of merged and stale git branches')
  .option('-d, --dry-run', 'Show what would be deleted without actually deleting')
  .option('-r, --remote', 'Also clean remote branches (origin)')
  .option('-s, --stale <days>', 'Mark branches with no commits in N days as stale', '90')
  .option('-f, --force', 'Skip confirmation prompts')
  .option('--merged', 'Show only merged branches (default)')
  .option('--all', 'Show all branches including non-merged')
  .parse(process.argv);

const opts = program.opts();

function run(cmd, silent = false) {
  try {
    return execSync(cmd, { encoding: 'utf8', stdio: silent ? 'pipe' : undefined }).trim();
  } catch (e) {
    return null;
  }
}

function isGitRepo() {
  return run('git rev-parse --is-inside-work-tree', true) === 'true';
}

function getCurrentBranch() {
  return run('git branch --show-current', true);
}

function getMergedBranches() {
  const output = run('git branch --merged HEAD', true);
  if (!output) return [];
  return output.split('\n')
    .map(b => b.trim().replace(/^\*\s*/, ''))
    .filter(b => b && b !== 'main' && b !== 'master' && b !== 'develop' && b !== getCurrentBranch());
}

function getAllBranches() {
  const output = run('git branch', true);
  if (!output) return [];
  return output.split('\n')
    .map(b => b.trim().replace(/^\*\s*/, ''))
    .filter(b => b && b !== getCurrentBranch());
}

function getBranchInfo(branch) {
  const lastCommit = run(`git log -1 --format="%cr|%s|%an" "${branch}"`, true);
  if (!lastCommit) return { date: 'unknown', message: '', author: '' };
  const [date, message, author] = lastCommit.split('|');
  return { date: date || 'unknown', message: message || '', author: author || '' };
}

function isMerged(branch) {
  const result = run(`git branch --merged HEAD | grep -x "  ${branch}"`, true);
  return result !== null && result.trim() === branch;
}

function getDaysSinceLastCommit(branch) {
  const timestamp = run(`git log -1 --format="%ct" "${branch}"`, true);
  if (!timestamp) return Infinity;
  const now = Math.floor(Date.now() / 1000);
  return Math.floor((now - parseInt(timestamp)) / 86400);
}

function deleteBranch(branch, force = false) {
  const flag = force ? '-D' : '-d';
  const result = run(`git branch ${flag} "${branch}"`, true);
  return result !== null;
}

function deleteRemoteBranch(branch) {
  const result = run(`git push origin --delete "${branch}"`, true);
  return result !== null;
}

function prompt(question) {
  return new Promise(resolve => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(question, answer => {
      rl.close();
      resolve(answer.trim().toLowerCase());
    });
  });
}

async function main() {
  if (!isGitRepo()) {
    console.error(chalk.red('Error: Not inside a git repository.'));
    process.exit(1);
  }

  const currentBranch = getCurrentBranch();
  console.log(chalk.bold.blue('\n  git-branchclean v' + VERSION));
  console.log(chalk.gray('  Current branch: ') + chalk.green(currentBranch) + '\n');

  // Fetch latest to have up-to-date remote info
  if (opts.remote) {
    process.stdout.write(chalk.gray('  Fetching remote... '));
    run('git fetch --prune', true);
    console.log(chalk.green('done'));
  }

  const staleDays = parseInt(opts.stale) || 90;
  const branches = opts.all ? getAllBranches() : getMergedBranches();

  if (branches.length === 0) {
    console.log(chalk.green('  No branches to clean up. Your repo is already tidy!'));
    process.exit(0);
  }

  // Build branch report
  const branchData = [];
  for (const branch of branches) {
    const info = getBranchInfo(branch);
    const days = getDaysSinceLastCommit(branch);
    const merged = isMerged(branch);
    const isStale = days >= staleDays;

    branchData.push({ branch, ...info, days, merged, isStale });
  }

  // Display table
  const colW = Math.max(...branchData.map(b => b.branch.length), 10);
  console.log(chalk.bold('  ' + 'BRANCH'.padEnd(colW + 2) + 'LAST COMMIT'.padEnd(20) + 'STATUS'.padEnd(12) + 'MESSAGE'));
  console.log(chalk.gray('  ' + '─'.repeat(colW + 60)));

  for (const b of branchData) {
    const branchCol = b.merged
      ? chalk.yellow(b.branch.padEnd(colW + 2))
      : b.isStale
        ? chalk.red(b.branch.padEnd(colW + 2))
        : chalk.white(b.branch.padEnd(colW + 2));

    const status = b.merged
      ? chalk.bgYellow.black(' merged ')
      : b.isStale
        ? chalk.bgRed.white(` stale>${staleDays}d `)
        : chalk.gray(' active ');

    const msg = b.message.length > 40 ? b.message.slice(0, 37) + '...' : b.message;
    console.log('  ' + branchCol + b.date.padEnd(20) + status.padEnd(12) + chalk.gray(msg));
  }

  console.log();
  const mergedCount = branchData.filter(b => b.merged).length;
  const staleCount = branchData.filter(b => b.isStale && !b.merged).length;

  console.log(chalk.yellow(`  Found ${mergedCount} merged branch(es)`) + (staleCount ? chalk.red(` and ${staleCount} stale branch(es)`) : ''));

  if (opts.dryRun) {
    console.log(chalk.cyan('\n  DRY RUN: No branches will be deleted.'));
    console.log(chalk.gray('  Remove --dry-run to actually delete these branches.\n'));
    process.exit(0);
  }

  // Filter to deletable
  const toDelete = branchData.filter(b => b.merged || b.isStale);

  if (toDelete.length === 0) {
    console.log(chalk.green('\n  Nothing to delete.'));
    process.exit(0);
  }

  if (!opts.force) {
    console.log(chalk.bold('\n  Branches to delete:'));
    for (const b of toDelete) {
      console.log(chalk.red('    - ' + b.branch) + chalk.gray(' (' + b.date + ')'));
    }

    const answer = await prompt(chalk.bold('\n  Delete these ' + toDelete.length + ' branch(es)? [y/N] '));
    if (answer !== 'y' && answer !== 'yes') {
      console.log(chalk.gray('\n  Aborted. No branches deleted.\n'));
      process.exit(0);
    }
  }

  // Delete
  let deleted = 0;
  let failed = 0;
  console.log();
  for (const b of toDelete) {
    const force = !b.merged; // force-delete stale unmerged branches
    const ok = deleteBranch(b.branch, force);
    if (ok) {
      console.log(chalk.green('  ✓ Deleted: ') + b.branch);
      deleted++;

      if (opts.remote) {
        const remoteOk = deleteRemoteBranch(b.branch);
        if (remoteOk) {
          console.log(chalk.green('    ✓ Remote deleted: origin/' + b.branch));
        } else {
          console.log(chalk.gray('    · Remote branch not found or already deleted'));
        }
      }
    } else {
      console.log(chalk.red('  ✗ Failed: ') + b.branch);
      failed++;
    }
  }

  console.log();
  console.log(chalk.bold('  Summary: ') +
    chalk.green(deleted + ' deleted') +
    (failed ? chalk.red(', ' + failed + ' failed') : '') +
    '\n');
}

main().catch(err => {
  console.error(chalk.red('Error: ' + err.message));
  process.exit(1);
});
