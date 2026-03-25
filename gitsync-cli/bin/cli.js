#!/usr/bin/env node
'use strict';

const { program } = require('commander');
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

let chalk;
try {
  chalk = require('chalk');
} catch (e) {
  chalk = { red: s => s, green: s => s, yellow: s => s, cyan: s => s, bold: s => s, gray: s => s, blue: s => s };
}

const pkg = require('../package.json');
const CONFIG_FILE = path.join(process.env.HOME || process.env.USERPROFILE, '.gitsync.json');

function loadConfig() {
  if (fs.existsSync(CONFIG_FILE)) {
    try { return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')); } catch (_) {}
  }
  return { repos: [] };
}

function saveConfig(config) {
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2));
}

function isGitRepo(dir) {
  return fs.existsSync(path.join(dir, '.git'));
}

function runGit(dir, cmd) {
  try {
    const out = execSync(`git -C "${dir}" ${cmd}`, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
    return { ok: true, output: out.trim() };
  } catch (e) {
    return { ok: false, output: e.stderr ? e.stderr.trim() : e.message };
  }
}

function getBranchInfo(dir) {
  const branch = runGit(dir, 'rev-parse --abbrev-ref HEAD');
  const status = runGit(dir, 'status --porcelain');
  const ahead = runGit(dir, 'rev-list @{u}..HEAD --count 2>/dev/null || echo 0');
  const behind = runGit(dir, 'rev-list HEAD..@{u} --count 2>/dev/null || echo 0');
  return {
    branch: branch.ok ? branch.output : '?',
    dirty: status.ok && status.output.length > 0,
    dirtyFiles: status.ok ? status.output.split('\n').filter(Boolean).length : 0,
    ahead: ahead.ok ? parseInt(ahead.output) || 0 : 0,
    behind: behind.ok ? parseInt(behind.output) || 0 : 0,
  };
}

function syncRepo(repoPath, options) {
  const name = path.basename(repoPath);
  const abs = path.resolve(repoPath);

  if (!fs.existsSync(abs)) {
    console.log(`  ${chalk.red('✗')} ${name}: ${chalk.red('Directory not found')}`);
    return false;
  }
  if (!isGitRepo(abs)) {
    console.log(`  ${chalk.red('✗')} ${name}: ${chalk.red('Not a git repository')}`);
    return false;
  }

  const info = getBranchInfo(abs);

  if (info.dirty && !options.force) {
    console.log(`  ${chalk.yellow('⚠')} ${name} [${info.branch}]: ${chalk.yellow(`${info.dirtyFiles} uncommitted change(s) — skipping`)}`);
    return false;
  }

  // Fetch first
  const fetch = runGit(abs, 'fetch --all --prune 2>&1');

  if (options.fetchOnly) {
    const status = fetch.ok ? chalk.green('fetched') : chalk.red('fetch failed');
    console.log(`  ${fetch.ok ? chalk.green('✓') : chalk.red('✗')} ${name} [${info.branch}]: ${status}`);
    return fetch.ok;
  }

  // Pull
  const pull = runGit(abs, `pull${options.rebase ? ' --rebase' : ''} 2>&1`);

  if (!pull.ok) {
    console.log(`  ${chalk.red('✗')} ${name} [${info.branch}]: ${chalk.red(pull.output.split('\n')[0])}`);
    return false;
  }

  const msg = pull.output.includes('Already up to date') || pull.output.includes('Already up-to-date')
    ? chalk.gray('already up to date')
    : chalk.green(pull.output.split('\n')[0]);

  const dirtyFlag = info.dirty ? chalk.yellow(' [dirty]') : '';
  console.log(`  ${chalk.green('✓')} ${name} [${info.branch}]${dirtyFlag}: ${msg}`);
  return true;
}

function statusRepo(repoPath) {
  const name = path.basename(repoPath);
  const abs = path.resolve(repoPath);

  if (!fs.existsSync(abs) || !isGitRepo(abs)) {
    console.log(`  ${chalk.red('✗')} ${name}: not a git repo or not found`);
    return;
  }

  const info = getBranchInfo(abs);
  const dirty = info.dirty ? chalk.yellow(` [${info.dirtyFiles} changed]`) : chalk.green(' [clean]');
  const sync = info.ahead > 0 || info.behind > 0
    ? chalk.cyan(` ↑${info.ahead} ↓${info.behind}`)
    : chalk.green(' [in sync]');

  console.log(`  ${chalk.cyan('●')} ${chalk.bold(name)} [${info.branch}]${dirty}${sync}`);
}

function discoverRepos(baseDir, depth) {
  const found = [];
  function walk(dir, currentDepth) {
    if (currentDepth > depth) return;
    try {
      if (isGitRepo(dir)) { found.push(dir); return; }
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules') {
          walk(path.join(dir, entry.name), currentDepth + 1);
        }
      }
    } catch (_) {}
  }
  walk(baseDir, 0);
  return found;
}

program
  .name('gitsync')
  .description('Sync multiple git repositories with one command')
  .version(pkg.version);

program
  .command('add <paths...>')
  .description('Add repositories to your sync list')
  .action(paths => {
    const config = loadConfig();
    let added = 0;
    for (const p of paths) {
      const abs = path.resolve(p);
      if (!config.repos.includes(abs)) {
        config.repos.push(abs);
        added++;
        console.log(chalk.green(`Added: ${abs}`));
      } else {
        console.log(chalk.yellow(`Already tracked: ${abs}`));
      }
    }
    saveConfig(config);
    console.log(chalk.bold(`\n${added} repo(s) added. Total: ${config.repos.length}\n`));
  });

program
  .command('remove <path>')
  .description('Remove a repository from sync list')
  .action(p => {
    const config = loadConfig();
    const abs = path.resolve(p);
    const idx = config.repos.indexOf(abs);
    if (idx === -1) {
      console.log(chalk.yellow(`Not in list: ${abs}`));
    } else {
      config.repos.splice(idx, 1);
      saveConfig(config);
      console.log(chalk.green(`Removed: ${abs}`));
    }
  });

program
  .command('list')
  .description('List tracked repositories')
  .action(() => {
    const config = loadConfig();
    if (config.repos.length === 0) {
      console.log(chalk.yellow('No repositories tracked. Use `gitsync add <path>` to add repos.'));
      return;
    }
    console.log(chalk.bold(`\nTracked repositories (${config.repos.length}):\n`));
    config.repos.forEach((r, i) => console.log(`  ${i + 1}. ${r}`));
    console.log('');
  });

program
  .command('status')
  .description('Show status of all tracked repositories')
  .action(() => {
    const config = loadConfig();
    if (config.repos.length === 0) {
      console.log(chalk.yellow('No repositories tracked.'));
      return;
    }
    console.log(chalk.bold(`\ngitsync status — ${config.repos.length} repo(s)\n`));
    config.repos.forEach(r => statusRepo(r));
    console.log('');
  });

program
  .command('sync [paths...]')
  .description('Sync tracked repos (or specific paths)')
  .option('-f, --fetch-only', 'Fetch only, do not pull')
  .option('-r, --rebase', 'Use rebase instead of merge')
  .option('--force', 'Pull even if dirty working tree')
  .action((paths, options) => {
    const config = loadConfig();
    const repos = paths.length > 0 ? paths.map(p => path.resolve(p)) : config.repos;
    if (repos.length === 0) {
      console.log(chalk.yellow('No repos to sync. Add with `gitsync add <path>` or pass paths directly.'));
      return;
    }
    const action = options.fetchOnly ? 'fetching' : 'syncing';
    console.log(chalk.bold(`\ngitsync — ${action} ${repos.length} repo(s)\n`));
    let ok = 0, skipped = 0;
    for (const r of repos) {
      const success = syncRepo(r, options);
      if (success) ok++; else skipped++;
    }
    console.log(chalk.bold(`\nDone: ${chalk.green(ok)} synced, ${chalk.yellow(skipped)} skipped\n`));
  });

program
  .command('discover [dir]')
  .description('Find git repos under a directory and add them')
  .option('-d, --depth <n>', 'Search depth', '3')
  .option('--dry-run', 'Show what would be added without adding')
  .action((dir, options) => {
    const base = dir ? path.resolve(dir) : process.cwd();
    console.log(chalk.bold(`\nDiscovering git repos under ${base}...\n`));
    const found = discoverRepos(base, Number(options.depth));
    if (found.length === 0) {
      console.log(chalk.yellow('No git repos found.'));
      return;
    }
    found.forEach(r => console.log(`  ${chalk.green('+')} ${r}`));
    if (!options.dryRun) {
      const config = loadConfig();
      let added = 0;
      for (const r of found) {
        if (!config.repos.includes(r)) { config.repos.push(r); added++; }
      }
      saveConfig(config);
      console.log(chalk.bold(`\nAdded ${added} new repo(s). Total tracked: ${config.repos.length}\n`));
    } else {
      console.log(chalk.gray('\n(dry-run: nothing added)\n'));
    }
  });

program.parse();
