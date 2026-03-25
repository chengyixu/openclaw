#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import Table from 'cli-table3';
import https from 'https';

// ─── Types ───────────────────────────────────────────────────────────────────

interface GitHubUser {
  login: string;
  name: string | null;
  bio: string | null;
  public_repos: number;
  followers: number;
  following: number;
  created_at: string;
  updated_at: string;
  avatar_url: string;
  html_url: string;
  location: string | null;
  company: string | null;
  blog: string | null;
  twitter_username: string | null;
}

interface GitHubRepo {
  name: string;
  full_name: string;
  description: string | null;
  stargazers_count: number;
  forks_count: number;
  watchers_count: number;
  language: string | null;
  html_url: string;
  fork: boolean;
  created_at: string;
  updated_at: string;
  pushed_at: string;
  open_issues_count: number;
  size: number;
  topics: string[];
  license: { spdx_id: string } | null;
}

interface GitHubEvent {
  type: string;
  repo: { name: string };
  created_at: string;
  payload: any;
}

interface RateLimitInfo {
  remaining: number;
  limit: number;
  reset: number;
}

// ─── API Layer ───────────────────────────────────────────────────────────────

const API_BASE = 'https://api.github.com';
let rateLimitInfo: RateLimitInfo = { remaining: 60, limit: 60, reset: 0 };

function httpGet(url: string): Promise<{ data: any; headers: any; statusCode: number }> {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(url);
    const options = {
      hostname: parsedUrl.hostname,
      path: parsedUrl.pathname + parsedUrl.search,
      method: 'GET',
      headers: {
        'User-Agent': 'ghstats-cli/1.0.0',
        'Accept': 'application/vnd.github.v3+json',
      },
    };

    const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
    if (token) {
      (options.headers as any)['Authorization'] = `Bearer ${token}`;
    }

    const req = https.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => {
        // Track rate limit
        const remaining = res.headers['x-ratelimit-remaining'];
        const limit = res.headers['x-ratelimit-limit'];
        const reset = res.headers['x-ratelimit-reset'];
        if (remaining) rateLimitInfo.remaining = parseInt(remaining as string, 10);
        if (limit) rateLimitInfo.limit = parseInt(limit as string, 10);
        if (reset) rateLimitInfo.reset = parseInt(reset as string, 10);

        try {
          const data = JSON.parse(body);
          resolve({ data, headers: res.headers, statusCode: res.statusCode || 0 });
        } catch {
          reject(new Error(`Failed to parse response from ${url}`));
        }
      });
    });

    req.on('error', reject);
    req.setTimeout(15000, () => {
      req.destroy();
      reject(new Error(`Request timed out: ${url}`));
    });
    req.end();
  });
}

async function apiGet<T>(path: string): Promise<T> {
  if (rateLimitInfo.remaining <= 1) {
    const resetTime = new Date(rateLimitInfo.reset * 1000);
    const waitSec = Math.max(0, Math.ceil((resetTime.getTime() - Date.now()) / 1000));
    throw new Error(
      `GitHub API rate limit exceeded. Resets at ${resetTime.toLocaleTimeString()} (${waitSec}s). ` +
      `Set GITHUB_TOKEN env var for 5000 req/hr instead of 60.`
    );
  }

  const { data, statusCode } = await httpGet(`${API_BASE}${path}`);

  if (statusCode === 404) {
    throw new Error(`Not found: ${path}`);
  }
  if (statusCode === 403 && data.message?.includes('rate limit')) {
    throw new Error(
      `GitHub API rate limit exceeded. Set GITHUB_TOKEN env var for higher limits.`
    );
  }
  if (statusCode && statusCode >= 400) {
    throw new Error(`GitHub API error (${statusCode}): ${data.message || 'Unknown error'}`);
  }

  return data as T;
}

async function getAllRepos(username: string): Promise<GitHubRepo[]> {
  const allRepos: GitHubRepo[] = [];
  let page = 1;
  const perPage = 100;

  while (true) {
    const repos = await apiGet<GitHubRepo[]>(
      `/users/${username}/repos?per_page=${perPage}&page=${page}&sort=updated&type=owner`
    );
    if (!repos || repos.length === 0) break;
    allRepos.push(...repos);
    if (repos.length < perPage) break;
    page++;
    // Safety: don't fetch more than 10 pages (1000 repos)
    if (page > 10) break;
  }

  return allRepos;
}

// ─── Data Processing ─────────────────────────────────────────────────────────

function computeLanguageBreakdown(repos: GitHubRepo[]): Map<string, number> {
  const langMap = new Map<string, number>();
  for (const repo of repos) {
    if (repo.language && !repo.fork) {
      langMap.set(repo.language, (langMap.get(repo.language) || 0) + 1);
    }
  }
  return new Map([...langMap.entries()].sort((a, b) => b[1] - a[1]));
}

function computeTotalStars(repos: GitHubRepo[]): number {
  return repos.reduce((sum, r) => sum + r.stargazers_count, 0);
}

function computeTotalForks(repos: GitHubRepo[]): number {
  return repos.reduce((sum, r) => sum + r.forks_count, 0);
}

function categorizeEvents(events: GitHubEvent[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const ev of events) {
    const friendly = eventTypeName(ev.type);
    map.set(friendly, (map.get(friendly) || 0) + 1);
  }
  return new Map([...map.entries()].sort((a, b) => b[1] - a[1]));
}

function eventTypeName(type: string): string {
  const names: Record<string, string> = {
    PushEvent: 'Pushes',
    CreateEvent: 'Branch/Tag Creates',
    DeleteEvent: 'Branch/Tag Deletes',
    IssuesEvent: 'Issues',
    IssueCommentEvent: 'Issue Comments',
    PullRequestEvent: 'Pull Requests',
    PullRequestReviewEvent: 'PR Reviews',
    PullRequestReviewCommentEvent: 'PR Review Comments',
    WatchEvent: 'Stars Given',
    ForkEvent: 'Forks Made',
    ReleaseEvent: 'Releases',
    PublicEvent: 'Repos Made Public',
    MemberEvent: 'Collaborator Added',
    GollumEvent: 'Wiki Edits',
    CommitCommentEvent: 'Commit Comments',
  };
  return names[type] || type.replace('Event', '');
}

function timeAgo(dateStr: string): string {
  const now = Date.now();
  const then = new Date(dateStr).getTime();
  const diffMs = now - then;
  const diffMin = Math.floor(diffMs / 60000);
  const diffHr = Math.floor(diffMs / 3600000);
  const diffDay = Math.floor(diffMs / 86400000);
  const diffMon = Math.floor(diffDay / 30);
  const diffYr = Math.floor(diffDay / 365);

  if (diffMin < 1) return 'just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHr < 24) return `${diffHr}h ago`;
  if (diffDay < 30) return `${diffDay}d ago`;
  if (diffMon < 12) return `${diffMon}mo ago`;
  return `${diffYr}y ago`;
}

function formatNumber(n: number): string {
  if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
  if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
  return n.toString();
}

function languageColor(lang: string): string {
  const colors: Record<string, string> = {
    JavaScript: '#f1e05a',
    TypeScript: '#3178c6',
    Python: '#3572A5',
    Java: '#b07219',
    Go: '#00ADD8',
    Rust: '#dea584',
    'C++': '#f34b7d',
    C: '#555555',
    'C#': '#178600',
    Ruby: '#701516',
    PHP: '#4F5D95',
    Swift: '#F05138',
    Kotlin: '#A97BFF',
    Dart: '#00B4AB',
    Shell: '#89e051',
    HTML: '#e34c26',
    CSS: '#563d7c',
    Vue: '#41b883',
    Scala: '#c22d40',
    Lua: '#000080',
    R: '#198CE7',
    Haskell: '#5e5086',
    Elixir: '#6e4a7e',
    Clojure: '#db5855',
  };
  return colors[lang] || '#888888';
}

// ─── Display Functions ───────────────────────────────────────────────────────

function printBanner(): void {
  console.log('');
  console.log(chalk.bold.cyan('  ╔═══════════════════════════════════════╗'));
  console.log(chalk.bold.cyan('  ║') + chalk.bold.white('     ghstats-cli  ') + chalk.gray('v1.0.0') + chalk.bold.cyan('              ║'));
  console.log(chalk.bold.cyan('  ║') + chalk.gray('     GitHub Profile Analyzer') + chalk.bold.cyan('           ║'));
  console.log(chalk.bold.cyan('  ╚═══════════════════════════════════════╝'));
  console.log('');
}

function printUserProfile(user: GitHubUser, totalStars: number, totalForks: number): void {
  console.log(chalk.bold.white('  ── Profile ──────────────────────────────────'));
  console.log('');

  const nameStr = user.name ? `${chalk.bold.white(user.name)} ${chalk.gray('(@' + user.login + ')')}` : chalk.bold.white('@' + user.login);
  console.log(`  ${nameStr}`);

  if (user.bio) {
    console.log(`  ${chalk.italic.gray(user.bio)}`);
  }

  console.log('');

  const profileTable = new Table({
    chars: {
      top: '', 'top-mid': '', 'top-left': '', 'top-right': '',
      bottom: '', 'bottom-mid': '', 'bottom-left': '', 'bottom-right': '',
      left: '  ', 'left-mid': '', mid: '', 'mid-mid': '',
      right: '', 'right-mid': '', middle: '  ',
    },
    style: { 'padding-left': 0, 'padding-right': 1 },
  });

  profileTable.push(
    [
      chalk.cyan('Repos'),
      chalk.cyan('Stars'),
      chalk.cyan('Forks'),
      chalk.cyan('Followers'),
      chalk.cyan('Following'),
    ],
    [
      chalk.bold.white(formatNumber(user.public_repos)),
      chalk.bold.yellow(formatNumber(totalStars)),
      chalk.bold.green(formatNumber(totalForks)),
      chalk.bold.magenta(formatNumber(user.followers)),
      chalk.bold.white(formatNumber(user.following)),
    ]
  );
  console.log(profileTable.toString());
  console.log('');

  const details: string[] = [];
  if (user.location) details.push(`${chalk.gray('Location:')} ${user.location}`);
  if (user.company) details.push(`${chalk.gray('Company:')} ${user.company}`);
  if (user.blog) details.push(`${chalk.gray('Blog:')} ${chalk.underline.blue(user.blog)}`);
  if (user.twitter_username) details.push(`${chalk.gray('Twitter:')} @${user.twitter_username}`);
  details.push(`${chalk.gray('Joined:')} ${new Date(user.created_at).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}`);

  for (const d of details) {
    console.log(`  ${d}`);
  }
  console.log('');
}

function printTopRepos(repos: GitHubRepo[], limit: number): void {
  console.log(chalk.bold.white(`  ── Top ${limit} Repositories by Stars ────────────────`));
  console.log('');

  const sorted = [...repos].sort((a, b) => b.stargazers_count - a.stargazers_count).slice(0, limit);

  if (sorted.length === 0) {
    console.log(chalk.gray('  No repositories found.'));
    console.log('');
    return;
  }

  const table = new Table({
    head: [
      chalk.cyan('#'),
      chalk.cyan('Repository'),
      chalk.cyan('Stars'),
      chalk.cyan('Forks'),
      chalk.cyan('Language'),
      chalk.cyan('Updated'),
    ],
    style: { head: [], border: ['gray'] },
    colWidths: [5, 30, 10, 10, 15, 12],
    wordWrap: true,
  });

  sorted.forEach((repo, i) => {
    const lang = repo.language || chalk.gray('N/A');
    const langStyled = repo.language ? chalk.hex(languageColor(repo.language))(repo.language) : chalk.gray('N/A');

    table.push([
      chalk.gray((i + 1).toString()),
      chalk.bold.white(repo.name),
      chalk.yellow(formatNumber(repo.stargazers_count)),
      chalk.green(formatNumber(repo.forks_count)),
      langStyled,
      chalk.gray(timeAgo(repo.pushed_at)),
    ]);
  });

  console.log(table.toString());
  console.log('');
}

function printLanguageBreakdown(langMap: Map<string, number>, totalRepos: number): void {
  console.log(chalk.bold.white('  ── Language Breakdown ────────────────────────'));
  console.log('');

  if (langMap.size === 0) {
    console.log(chalk.gray('  No language data available.'));
    console.log('');
    return;
  }

  const maxBarWidth = 30;
  const maxCount = Math.max(...langMap.values());
  let shown = 0;
  const maxLangs = 12;

  for (const [lang, count] of langMap) {
    if (shown >= maxLangs) break;
    const pct = ((count / totalRepos) * 100).toFixed(1);
    const barLen = Math.max(1, Math.round((count / maxCount) * maxBarWidth));
    const bar = chalk.hex(languageColor(lang))('█'.repeat(barLen));
    const label = chalk.hex(languageColor(lang))(lang.padEnd(14));
    console.log(`  ${label} ${bar} ${chalk.gray(count + ' repos')} ${chalk.gray('(' + pct + '%)')}`);
    shown++;
  }

  if (langMap.size > maxLangs) {
    console.log(chalk.gray(`  ... and ${langMap.size - maxLangs} more languages`));
  }
  console.log('');
}

function printActivitySummary(events: GitHubEvent[]): void {
  console.log(chalk.bold.white('  ── Recent Activity (last 90 days) ───────────'));
  console.log('');

  if (events.length === 0) {
    console.log(chalk.gray('  No recent public activity found.'));
    console.log('');
    return;
  }

  const categorized = categorizeEvents(events);
  const table = new Table({
    chars: {
      top: '', 'top-mid': '', 'top-left': '', 'top-right': '',
      bottom: '', 'bottom-mid': '', 'bottom-left': '', 'bottom-right': '',
      left: '  ', 'left-mid': '', mid: '', 'mid-mid': '',
      right: '', 'right-mid': '', middle: '  ',
    },
    style: { 'padding-left': 0, 'padding-right': 1 },
  });

  for (const [type, count] of categorized) {
    table.push([chalk.gray(type), chalk.bold.white(count.toString())]);
  }
  console.log(table.toString());
  console.log('');

  // Show last 5 events
  console.log(chalk.gray('  Latest events:'));
  const recent = events.slice(0, 5);
  for (const ev of recent) {
    const action = eventTypeName(ev.type).toLowerCase();
    const repoName = ev.repo.name.split('/')[1] || ev.repo.name;
    console.log(`  ${chalk.gray('  >')} ${chalk.white(action)} on ${chalk.cyan(repoName)} ${chalk.gray(timeAgo(ev.created_at))}`);
  }
  console.log('');
}

function printRepoDetail(repo: GitHubRepo): void {
  console.log(chalk.bold.white(`  ── Repository: ${repo.full_name} ──────────`));
  console.log('');

  if (repo.description) {
    console.log(`  ${chalk.italic.gray(repo.description)}`);
    console.log('');
  }

  const table = new Table({
    chars: {
      top: '', 'top-mid': '', 'top-left': '', 'top-right': '',
      bottom: '', 'bottom-mid': '', 'bottom-left': '', 'bottom-right': '',
      left: '  ', 'left-mid': '', mid: '', 'mid-mid': '',
      right: '', 'right-mid': '', middle: '  ',
    },
    style: { 'padding-left': 0, 'padding-right': 1 },
  });

  table.push(
    [chalk.cyan('Stars'), chalk.cyan('Forks'), chalk.cyan('Watchers'), chalk.cyan('Issues')],
    [
      chalk.bold.yellow(formatNumber(repo.stargazers_count)),
      chalk.bold.green(formatNumber(repo.forks_count)),
      chalk.bold.white(formatNumber(repo.watchers_count)),
      chalk.bold.red(formatNumber(repo.open_issues_count)),
    ]
  );
  console.log(table.toString());
  console.log('');

  const details: string[] = [];
  if (repo.language) details.push(`${chalk.gray('Language:')} ${chalk.hex(languageColor(repo.language))(repo.language)}`);
  if (repo.license) details.push(`${chalk.gray('License:')} ${repo.license.spdx_id}`);
  if (repo.topics && repo.topics.length > 0) {
    details.push(`${chalk.gray('Topics:')} ${repo.topics.map(t => chalk.cyan(t)).join(', ')}`);
  }
  details.push(`${chalk.gray('Size:')} ${(repo.size / 1024).toFixed(1)} MB`);
  details.push(`${chalk.gray('Created:')} ${new Date(repo.created_at).toLocaleDateString()}`);
  details.push(`${chalk.gray('Last push:')} ${timeAgo(repo.pushed_at)}`);
  details.push(`${chalk.gray('URL:')} ${chalk.underline.blue(repo.html_url)}`);

  for (const d of details) {
    console.log(`  ${d}`);
  }
  console.log('');
}

function printRateLimitStatus(): void {
  const pct = ((rateLimitInfo.remaining / rateLimitInfo.limit) * 100).toFixed(0);
  const color = rateLimitInfo.remaining < 10 ? chalk.red : rateLimitInfo.remaining < 30 ? chalk.yellow : chalk.green;
  console.log(chalk.gray(`  API Rate Limit: ${color(rateLimitInfo.remaining + '/' + rateLimitInfo.limit)} remaining (${pct}%)`));

  if (!process.env.GITHUB_TOKEN && !process.env.GH_TOKEN) {
    console.log(chalk.gray('  Tip: Set GITHUB_TOKEN env var for 5,000 requests/hour (vs 60 unauthenticated)'));
  }
  console.log('');
}

// ─── Commands ────────────────────────────────────────────────────────────────

async function handleUser(username: string, options: { top?: string; json?: boolean }): Promise<void> {
  const topN = parseInt(options.top || '10', 10);

  printBanner();
  console.log(chalk.gray(`  Fetching data for ${chalk.white(username)}...`));
  console.log('');

  try {
    // Fetch user profile
    const user = await apiGet<GitHubUser>(`/users/${username}`);

    // Fetch all repos
    const repos = await getAllRepos(username);
    const ownRepos = repos.filter(r => !r.fork);

    // Fetch recent events
    let events: GitHubEvent[] = [];
    try {
      events = await apiGet<GitHubEvent[]>(`/users/${username}/events/public?per_page=100`);
    } catch {
      // Events endpoint can fail for various reasons, non-critical
    }

    const totalStars = computeTotalStars(ownRepos);
    const totalForks = computeTotalForks(ownRepos);
    const langMap = computeLanguageBreakdown(repos);

    if (options.json) {
      const output = {
        profile: {
          username: user.login,
          name: user.name,
          bio: user.bio,
          location: user.location,
          company: user.company,
          blog: user.blog,
          repos: user.public_repos,
          followers: user.followers,
          following: user.following,
          totalStars,
          totalForks,
          joined: user.created_at,
        },
        topRepos: ownRepos
          .sort((a, b) => b.stargazers_count - a.stargazers_count)
          .slice(0, topN)
          .map(r => ({
            name: r.name,
            stars: r.stargazers_count,
            forks: r.forks_count,
            language: r.language,
            url: r.html_url,
          })),
        languages: Object.fromEntries(langMap),
        recentActivity: Object.fromEntries(categorizeEvents(events)),
      };
      console.log(JSON.stringify(output, null, 2));
      return;
    }

    printUserProfile(user, totalStars, totalForks);
    printTopRepos(ownRepos, topN);
    printLanguageBreakdown(langMap, ownRepos.length);
    printActivitySummary(events);
    printRateLimitStatus();

  } catch (err: any) {
    if (err.message.includes('Not found')) {
      console.error(chalk.red(`  Error: GitHub user "${username}" not found.`));
    } else {
      console.error(chalk.red(`  Error: ${err.message}`));
    }
    process.exit(1);
  }
}

async function handleRepo(repoPath: string, options: { json?: boolean }): Promise<void> {
  // Parse owner/repo from URL or path
  let owner: string;
  let name: string;

  if (repoPath.includes('github.com')) {
    const match = repoPath.match(/github\.com\/([^/]+)\/([^/]+)/);
    if (!match) {
      console.error(chalk.red('  Error: Invalid GitHub URL.'));
      process.exit(1);
    }
    owner = match[1];
    name = match[2].replace('.git', '');
  } else if (repoPath.includes('/')) {
    [owner, name] = repoPath.split('/');
  } else {
    console.error(chalk.red('  Error: Please provide owner/repo or a GitHub URL.'));
    process.exit(1);
  }

  printBanner();
  console.log(chalk.gray(`  Fetching repo ${chalk.white(owner + '/' + name)}...`));
  console.log('');

  try {
    const repo = await apiGet<GitHubRepo>(`/repos/${owner}/${name}`);

    if (options.json) {
      console.log(JSON.stringify({
        name: repo.full_name,
        description: repo.description,
        stars: repo.stargazers_count,
        forks: repo.forks_count,
        watchers: repo.watchers_count,
        issues: repo.open_issues_count,
        language: repo.language,
        license: repo.license?.spdx_id || null,
        topics: repo.topics,
        created: repo.created_at,
        lastPush: repo.pushed_at,
        url: repo.html_url,
      }, null, 2));
      return;
    }

    printRepoDetail(repo);
    printRateLimitStatus();

  } catch (err: any) {
    if (err.message.includes('Not found')) {
      console.error(chalk.red(`  Error: Repository "${owner}/${name}" not found.`));
    } else {
      console.error(chalk.red(`  Error: ${err.message}`));
    }
    process.exit(1);
  }
}

async function handleCompare(usernames: string[], options: { json?: boolean }): Promise<void> {
  if (usernames.length < 2) {
    console.error(chalk.red('  Error: Please provide at least 2 usernames to compare.'));
    process.exit(1);
  }

  printBanner();
  console.log(chalk.gray(`  Comparing ${usernames.length} profiles...`));
  console.log('');

  try {
    const results = await Promise.all(
      usernames.map(async (u) => {
        const user = await apiGet<GitHubUser>(`/users/${u}`);
        const repos = await getAllRepos(u);
        const ownRepos = repos.filter(r => !r.fork);
        const totalStars = computeTotalStars(ownRepos);
        const totalForks = computeTotalForks(ownRepos);
        const topLang = computeLanguageBreakdown(repos);
        const primaryLang = topLang.size > 0 ? [...topLang.entries()][0][0] : 'N/A';
        return { user, totalStars, totalForks, primaryLang, repoCount: ownRepos.length };
      })
    );

    if (options.json) {
      console.log(JSON.stringify(results.map(r => ({
        username: r.user.login,
        name: r.user.name,
        repos: r.repoCount,
        stars: r.totalStars,
        forks: r.totalForks,
        followers: r.user.followers,
        primaryLanguage: r.primaryLang,
      })), null, 2));
      return;
    }

    const table = new Table({
      head: [
        chalk.cyan('Metric'),
        ...results.map(r => chalk.bold.white('@' + r.user.login)),
      ],
      style: { head: [], border: ['gray'] },
    });

    table.push(
      [chalk.gray('Name'), ...results.map(r => r.user.name || chalk.gray('N/A'))],
      [chalk.gray('Repos'), ...results.map(r => chalk.white(r.repoCount.toString()))],
      [chalk.gray('Total Stars'), ...results.map(r => chalk.yellow(formatNumber(r.totalStars)))],
      [chalk.gray('Total Forks'), ...results.map(r => chalk.green(formatNumber(r.totalForks)))],
      [chalk.gray('Followers'), ...results.map(r => chalk.magenta(formatNumber(r.user.followers)))],
      [chalk.gray('Following'), ...results.map(r => chalk.white(formatNumber(r.user.following)))],
      [chalk.gray('Primary Lang'), ...results.map(r => r.primaryLang)],
      [chalk.gray('Joined'), ...results.map(r => new Date(r.user.created_at).getFullYear().toString())],
    );

    console.log(table.toString());
    console.log('');
    printRateLimitStatus();

  } catch (err: any) {
    console.error(chalk.red(`  Error: ${err.message}`));
    process.exit(1);
  }
}

// ─── CLI Setup ───────────────────────────────────────────────────────────────

const program = new Command();

program
  .name('ghstats')
  .description('GitHub profile and repository statistics analyzer')
  .version('1.0.0');

program
  .command('user <username>')
  .description('Analyze a GitHub user profile')
  .option('-t, --top <n>', 'Number of top repos to show', '10')
  .option('--json', 'Output raw JSON data')
  .action(handleUser);

program
  .command('repo <path>')
  .description('Analyze a GitHub repository (owner/repo or URL)')
  .option('--json', 'Output raw JSON data')
  .action(handleRepo);

program
  .command('compare <users...>')
  .description('Compare multiple GitHub profiles side by side')
  .option('--json', 'Output raw JSON data')
  .action(handleCompare);

// Default: if just a username is passed, treat as user command
program
  .argument('[target]', 'GitHub username, owner/repo, or repo URL')
  .option('-t, --top <n>', 'Number of top repos to show', '10')
  .option('--json', 'Output raw JSON data')
  .action(async (target, options) => {
    if (!target) {
      program.help();
      return;
    }

    // Auto-detect: is it a repo path/URL or a username?
    if (target.includes('/')) {
      await handleRepo(target, options);
    } else {
      await handleUser(target, options);
    }
  });

program.parse();
