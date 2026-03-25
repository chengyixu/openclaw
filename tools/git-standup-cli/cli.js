#!/usr/bin/env node

'use strict';

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

// ANSI color codes
const colors = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  cyan: '\x1b[36m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  red: '\x1b[31m',
  white: '\x1b[37m',
  gray: '\x1b[90m',
};

function colorize(text, color) {
  if (!process.stdout.isTTY) return text;
  return `${colors[color] || ''}${text}${colors.reset}`;
}

function bold(text) {
  if (!process.stdout.isTTY) return text;
  return `${colors.bold}${text}${colors.reset}`;
}

function parseArgs(argv) {
  const args = argv.slice(2);
  const opts = {
    days: null,
    since: null,
    until: null,
    author: null,
    allRepos: false,
    format: 'default',
    help: false,
    version: false,
    noColor: false,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--version' || arg === '-v') {
      opts.version = true;
    } else if (arg === '--all-repos' || arg === '-a') {
      opts.allRepos = true;
    } else if (arg === '--no-color') {
      opts.noColor = true;
    } else if ((arg === '--days' || arg === '-d') && args[i + 1]) {
      opts.days = parseInt(args[++i], 10);
    } else if ((arg === '--author' || arg === '-u') && args[i + 1]) {
      opts.author = args[++i];
    } else if ((arg === '--since' || arg === '-s') && args[i + 1]) {
      opts.since = args[++i];
    } else if ((arg === '--until') && args[i + 1]) {
      opts.until = args[++i];
    } else if ((arg === '--format' || arg === '-f') && args[i + 1]) {
      opts.format = args[++i];
    }
  }

  return opts;
}

function printHelp() {
  console.log(`
${bold('git-standup')} — Generate daily standup reports from git commits

${bold('USAGE')}
  git-standup [options]
  standup [options]

${bold('OPTIONS')}
  --days, -d <n>          Show commits from last N days (default: 1 = yesterday)
  --author, -u <name>     Filter commits by author name (default: git config user.name)
  --since, -s <date>      Custom start date (e.g. "2024-01-01" or "last monday")
  --until <date>          Custom end date (default: now)
  --all-repos, -a         Scan all git repos in subdirectories
  --format, -f <type>     Output format: default | slack | markdown | plain
  --no-color              Disable colored output
  --version, -v           Show version
  --help, -h              Show this help

${bold('EXAMPLES')}
  git-standup                        # Yesterday's commits
  git-standup --days 3               # Last 3 days
  git-standup --author "Alice"       # Filter by author
  git-standup --all-repos            # All repos in current dir
  git-standup --format slack         # Slack-ready output with emoji
  git-standup --format markdown      # Markdown output
  git-standup --since "last monday"  # Since last Monday

${bold('WORKFLOW')}
  Run every morning before standup to instantly know what you did yesterday.
  Use --format slack to paste directly into your Slack standup channel.
`);
}

function getGitUser() {
  try {
    return execSync('git config user.name', { encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

function isGitRepo(dir) {
  try {
    execSync('git rev-parse --git-dir', { cwd: dir, stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function getRepoName(dir) {
  try {
    const remote = execSync('git remote get-url origin', {
      cwd: dir, encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore']
    }).trim();
    const match = remote.match(/([^/\\]+?)(?:\.git)?$/);
    return match ? match[1] : path.basename(dir);
  } catch {
    return path.basename(dir);
  }
}

function buildGitCommand(opts) {
  let sinceFlag = '';
  let untilFlag = '';

  if (opts.since) {
    sinceFlag = `--since="${opts.since}"`;
  } else if (opts.days && opts.days > 0) {
    sinceFlag = `--since="${opts.days} days ago"`;
  } else {
    sinceFlag = '--since="yesterday"';
  }

  if (opts.until) {
    untilFlag = `--until="${opts.until}"`;
  }

  const authorFlag = opts.author ? `--author="${opts.author}"` : '';
  const format = '--format="%H|||%h|||%s|||%an|||%cr|||%ci"';

  return `git log --no-merges ${sinceFlag} ${untilFlag} ${authorFlag} ${format}`.trim().replace(/\s+/g, ' ');
}

function fetchCommits(dir, opts) {
  const cmd = buildGitCommand(opts);
  try {
    const output = execSync(cmd, {
      cwd: dir,
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'ignore'],
    }).trim();

    if (!output) return [];

    return output.split('\n').filter(Boolean).map(line => {
      const parts = line.split('|||');
      return {
        fullHash: parts[0] || '',
        hash: parts[1] || '',
        message: parts[2] || '',
        author: parts[3] || '',
        relativeTime: parts[4] || '',
        isoTime: parts[5] || '',
      };
    });
  } catch {
    return [];
  }
}

function findGitRepos(baseDir, maxDepth = 2) {
  const repos = [];

  function scan(dir, depth) {
    if (depth > maxDepth) return;
    if (isGitRepo(dir)) {
      repos.push(dir);
      return; // don't recurse into nested git repos
    }
    try {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules') {
          scan(path.join(dir, entry.name), depth + 1);
        }
      }
    } catch {
      // skip unreadable dirs
    }
  }

  scan(baseDir, 0);
  return repos;
}

function formatDefault(repoName, commits) {
  const lines = [];
  lines.push(bold(colorize(`\u25B6 ${repoName}`, 'cyan')));
  for (const c of commits) {
    const hash = colorize(c.hash, 'yellow');
    const msg = c.message;
    const time = colorize(`(${c.relativeTime})`, 'gray');
    const author = colorize(`[${c.author}]`, 'dim');
    lines.push(`  ${hash}  ${msg} ${time} ${author}`);
  }
  return lines.join('\n');
}

function formatSlack(repoName, commits) {
  const lines = [];
  lines.push(`:file_folder: *${repoName}*`);
  for (const c of commits) {
    lines.push(`:white_check_mark: \`${c.hash}\` ${c.message} _(${c.relativeTime})_`);
  }
  return lines.join('\n');
}

function formatMarkdown(repoName, commits) {
  const lines = [];
  lines.push(`### ${repoName}`);
  for (const c of commits) {
    lines.push(`- \`${c.hash}\` ${c.message} *(${c.relativeTime})*`);
  }
  return lines.join('\n');
}

function formatPlain(repoName, commits) {
  const lines = [];
  lines.push(`[${repoName}]`);
  for (const c of commits) {
    lines.push(`  ${c.hash}  ${c.message}  (${c.relativeTime})  [${c.author}]`);
  }
  return lines.join('\n');
}

function formatRepo(repoName, commits, format) {
  switch (format) {
    case 'slack': return formatSlack(repoName, commits);
    case 'markdown': return formatMarkdown(repoName, commits);
    case 'plain': return formatPlain(repoName, commits);
    default: return formatDefault(repoName, commits);
  }
}

function buildHeader(opts, author) {
  const now = new Date();
  let rangeLabel = '';

  if (opts.since) {
    rangeLabel = `since ${opts.since}`;
  } else if (opts.days && opts.days > 1) {
    rangeLabel = `last ${opts.days} days`;
  } else {
    rangeLabel = 'yesterday';
  }

  const authorLabel = author || 'all authors';

  if (opts.format === 'slack') {
    return `:clipboard: *Standup Report* — ${rangeLabel} — ${authorLabel}\n`;
  } else if (opts.format === 'markdown') {
    return `## Standup Report — ${rangeLabel} — ${authorLabel}\n\n_Generated: ${now.toLocaleString()}_\n`;
  } else if (opts.format === 'plain') {
    return `Standup Report — ${rangeLabel} — ${authorLabel}\nGenerated: ${now.toLocaleString()}\n`;
  } else {
    return `${bold(colorize('Standup Report', 'magenta'))} ${colorize(`— ${rangeLabel} — ${colorize(authorLabel, 'cyan')}`, 'white')}\n`;
  }
}

function main() {
  const opts = parseArgs(process.argv);

  if (opts.version) {
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8'));
    console.log(pkg.version);
    process.exit(0);
  }

  if (opts.help) {
    printHelp();
    process.exit(0);
  }

  if (opts.noColor) {
    Object.keys(colors).forEach(k => { colors[k] = ''; });
  }

  // Resolve author
  if (!opts.author) {
    opts.author = getGitUser();
  }

  // Determine repos to scan
  const cwd = process.cwd();
  let repoDirs = [];

  if (opts.allRepos) {
    repoDirs = findGitRepos(cwd);
    if (repoDirs.length === 0) {
      console.error(colorize('No git repositories found in subdirectories.', 'red'));
      process.exit(1);
    }
  } else if (isGitRepo(cwd)) {
    repoDirs = [cwd];
  } else {
    // Try scanning one level deep automatically
    repoDirs = findGitRepos(cwd, 1);
    if (repoDirs.length === 0) {
      console.error(colorize('Not a git repository. Run from inside a git repo or use --all-repos.', 'red'));
      process.exit(1);
    }
  }

  console.log(buildHeader(opts, opts.author));

  let totalCommits = 0;
  const sections = [];

  for (const dir of repoDirs) {
    const commits = fetchCommits(dir, opts);
    if (commits.length > 0) {
      const name = getRepoName(dir);
      sections.push(formatRepo(name, commits, opts.format));
      totalCommits += commits.length;
    }
  }

  if (sections.length === 0) {
    const msg = opts.author
      ? `No commits found for "${opts.author}" in the specified time range.`
      : 'No commits found in the specified time range.';
    console.log(colorize(msg, 'yellow'));
    process.exit(0);
  }

  console.log(sections.join('\n\n'));

  const separator = opts.format === 'slack' ? '' : colorize('\n' + '─'.repeat(50), 'gray');
  if (separator) console.log(separator);

  const summary = `${totalCommits} commit${totalCommits !== 1 ? 's' : ''} across ${sections.length} repo${sections.length !== 1 ? 's' : ''}`;
  if (opts.format === 'slack') {
    console.log(`\n:bar_chart: _${summary}_`);
  } else if (opts.format === 'markdown') {
    console.log(`\n> ${summary}`);
  } else if (opts.format === 'plain') {
    console.log(`\n${summary}`);
  } else {
    console.log(colorize(`\n${summary}`, 'green'));
  }
}

main();
