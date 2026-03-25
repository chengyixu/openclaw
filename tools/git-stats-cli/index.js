#!/usr/bin/env node
'use strict';

const { execSync } = require('child_process');

function parseArgs(argv) {
  const args = argv.slice(2);
  const opts = { days: null, author: null, help: false };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--help' || args[i] === '-h') { opts.help = true; }
    else if (args[i] === '--days' && args[i + 1]) { opts.days = parseInt(args[++i], 10); }
    else if (args[i] === '--author' && args[i + 1]) { opts.author = args[++i]; }
  }
  return opts;
}

function run(cmd) {
  try {
    return execSync(cmd, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
  } catch (e) {
    return null;
  }
}

function isGitRepo() {
  return run('git rev-parse --is-inside-work-tree') === 'true';
}

function getRepoName() {
  const remote = run('git remote get-url origin 2>/dev/null');
  if (remote) {
    const match = remote.match(/\/([^/]+?)(\.git)?$/);
    if (match) return match[1];
  }
  return run('basename $(git rev-parse --show-toplevel)') || 'unknown';
}

function buildLogCommand(opts) {
  let cmd = 'git log --no-merges --pretty=format:"%an"';
  if (opts.days) cmd += ` --since="${opts.days} days ago"`;
  if (opts.author) cmd += ` --author="${opts.author}"`;
  return cmd;
}

function getAuthorCommits(opts) {
  const cmd = buildLogCommand(opts);
  const output = run(cmd);
  if (!output) return {};
  const counts = {};
  output.split('\n').forEach(author => {
    author = author.trim();
    if (author) counts[author] = (counts[author] || 0) + 1;
  });
  return counts;
}

function getNumstatData(opts) {
  let cmd = 'git log --no-merges --numstat --pretty=format:""';
  if (opts.days) cmd += ` --since="${opts.days} days ago"`;
  if (opts.author) cmd += ` --author="${opts.author}"`;
  const output = run(cmd);
  if (!output) return { added: 0, removed: 0, files: new Set() };
  let added = 0, removed = 0;
  const files = new Set();
  output.split('\n').forEach(line => {
    const parts = line.trim().split(/\s+/);
    if (parts.length >= 3 && /^\d+$/.test(parts[0]) && /^\d+$/.test(parts[1])) {
      added += parseInt(parts[0], 10);
      removed += parseInt(parts[1], 10);
      files.add(parts[2]);
    }
  });
  return { added, removed, files };
}

function getBranchInfo() {
  const current = run('git branch --show-current') || run('git rev-parse --abbrev-ref HEAD') || 'unknown';
  const total = run('git branch -a | wc -l');
  return { current, total: total ? parseInt(total.trim(), 10) : 0 };
}

function getFirstCommitDate(opts) {
  let cmd = 'git log --no-merges --pretty=format:"%ad" --date=short';
  if (opts.days) cmd += ` --since="${opts.days} days ago"`;
  if (opts.author) cmd += ` --author="${opts.author}"`;
  const output = run(cmd);
  if (!output) return null;
  const lines = output.split('\n').filter(Boolean);
  return lines[lines.length - 1] || null;
}

function getLastCommitDate(opts) {
  let cmd = 'git log --no-merges --pretty=format:"%ad" --date=short -1';
  if (opts.days) cmd += ` --since="${opts.days} days ago"`;
  if (opts.author) cmd += ` --author="${opts.author}"`;
  return run(cmd) || null;
}

function colorize(str, code) {
  return `\x1b[${code}m${str}\x1b[0m`;
}

function printHelp() {
  console.log(`
${colorize('git-stats-cli', '1;36')} — Git repository statistics

${colorize('USAGE', '1;33')}
  git-stats-cli [options]

${colorize('OPTIONS', '1;33')}
  --days <n>       Limit stats to the last N days
  --author <name>  Filter commits by author name
  -h, --help       Show this help message

${colorize('EXAMPLES', '1;33')}
  git-stats-cli
  git-stats-cli --days 30
  git-stats-cli --author "Alice"
  git-stats-cli --days 7 --author "Bob"
`);
}

function main() {
  const opts = parseArgs(process.argv);

  if (opts.help) {
    printHelp();
    process.exit(0);
  }

  if (!isGitRepo()) {
    console.error(colorize('Error: Not a git repository.', '1;31'));
    process.exit(1);
  }

  const repoName = getRepoName();
  const authorCommits = getAuthorCommits(opts);
  const numstat = getNumstatData(opts);
  const branchInfo = getBranchInfo();
  const firstDate = getFirstCommitDate(opts);
  const lastDate = getLastCommitDate(opts);
  const totalCommits = Object.values(authorCommits).reduce((a, b) => a + b, 0);

  const header = opts.days
    ? `Stats for ${colorize(repoName, '1;36')} (last ${colorize(opts.days, '1;33')} days${opts.author ? `, author: ${colorize(opts.author, '1;35')}` : ''})`
    : `Stats for ${colorize(repoName, '1;36')}${opts.author ? ` (author: ${colorize(opts.author, '1;35')})` : ''}`;

  console.log('\n' + header);
  console.log(colorize('─'.repeat(50), '90'));

  console.log(colorize('Repository', '1;33'));
  console.log(`  Branch:         ${colorize(branchInfo.current, '1;32')}`);
  console.log(`  Total branches: ${branchInfo.total}`);
  if (firstDate && lastDate) {
    console.log(`  Period:         ${firstDate} → ${lastDate}`);
  }

  console.log('');
  console.log(colorize('Commit Stats', '1;33'));
  console.log(`  Total commits:  ${colorize(totalCommits, '1;37')}`);
  console.log(`  Lines added:    ${colorize('+' + numstat.added.toLocaleString(), '1;32')}`);
  console.log(`  Lines removed:  ${colorize('-' + numstat.removed.toLocaleString(), '1;31')}`);
  console.log(`  Files changed:  ${colorize(numstat.files.size.toLocaleString(), '1;37')}`);

  const authors = Object.entries(authorCommits).sort((a, b) => b[1] - a[1]);
  if (authors.length > 0) {
    console.log('');
    console.log(colorize('Commits by Author', '1;33'));
    const maxNameLen = Math.max(...authors.map(([n]) => n.length), 10);
    const maxCount = authors[0][1];
    authors.forEach(([name, count], idx) => {
      const bar = '█'.repeat(Math.round((count / maxCount) * 20));
      const pct = totalCommits > 0 ? ((count / totalCommits) * 100).toFixed(1) : '0.0';
      const rank = idx === 0 ? colorize(' #1', '1;33') : `  #${idx + 1}`;
      console.log(`${rank} ${name.padEnd(maxNameLen)}  ${colorize(String(count).padStart(4), '1;37')} ${colorize(bar, '36')} ${pct}%`);
    });
  }

  console.log('');
}

main();
