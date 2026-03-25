#!/usr/bin/env node
'use strict';

const https = require('https');
const { argv } = process;

// --- Color helpers (no deps) ---
const c = {
  reset: '\x1b[0m',
  bold:  '\x1b[1m',
  dim:   '\x1b[2m',
  green: '\x1b[32m',
  yellow:'\x1b[33m',
  red:   '\x1b[31m',
  cyan:  '\x1b[36m',
  blue:  '\x1b[34m',
  white: '\x1b[37m',
  gray:  '\x1b[90m',
};

function clr(color, text) {
  if (process.env.NO_COLOR || !process.stdout.isTTY) return text;
  return `${c[color]}${text}${c.reset}`;
}

function bold(text) {
  if (process.env.NO_COLOR || !process.stdout.isTTY) return text;
  return `${c.bold}${text}${c.reset}`;
}

// --- HTTP helper ---
function get(url, token) {
  return new Promise((resolve, reject) => {
    const headers = {
      'User-Agent': 'repo-health-cli/1.0.0',
      'Accept': 'application/vnd.github.v3+json',
    };
    if (token) headers['Authorization'] = `token ${token}`;
    const opts = new URL(url);
    https.get({ hostname: opts.hostname, path: opts.pathname + opts.search, headers }, (res) => {
      let body = '';
      res.on('data', d => body += d);
      res.on('end', () => {
        if (res.statusCode === 404) return reject(new Error('Repository not found (404)'));
        if (res.statusCode === 403) return reject(new Error('GitHub rate limit hit. Set GITHUB_TOKEN env var.'));
        if (res.statusCode !== 200) return reject(new Error(`GitHub API returned ${res.statusCode}`));
        try { resolve(JSON.parse(body)); } catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}

// --- Utility ---
function daysSince(dateStr) {
  if (!dateStr) return null;
  return Math.floor((Date.now() - new Date(dateStr).getTime()) / 86400000);
}

function pluralize(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

function statusIcon(status) {
  if (process.env.NO_COLOR || !process.stdout.isTTY) {
    return status === 'green' ? '[OK]' : status === 'yellow' ? '[WARN]' : '[CRIT]';
  }
  return status === 'green' ? clr('green', '✔') : status === 'yellow' ? clr('yellow', '⚠') : clr('red', '✖');
}

function scoreColor(score) {
  if (score >= 75) return 'green';
  if (score >= 45) return 'yellow';
  return 'red';
}

// --- Fetch all needed data ---
async function fetchRepoData(owner, repo, token) {
  const base = `https://api.github.com/repos/${owner}/${repo}`;
  const [repoInfo, releases, contributors, community] = await Promise.all([
    get(base, token),
    get(`${base}/releases?per_page=5`, token).catch(() => []),
    get(`${base}/contributors?per_page=1&anon=true`, token).catch(() => null),
    get(`${base}/community/profile`, token).catch(() => null),
  ]);
  return { repoInfo, releases, contributors, community };
}

// --- Analysis functions ---
function analyzeActivity(repoInfo) {
  const days = daysSince(repoInfo.pushed_at);
  let status, label;
  if (days === null) { status = 'red'; label = 'Unknown'; }
  else if (days <= 30)  { status = 'green';  label = `${days}d ago`; }
  else if (days <= 180) { status = 'yellow'; label = `${days}d ago`; }
  else                  { status = 'red';    label = `${days}d ago — inactive`; }
  return { days, status, label };
}

function analyzeIssues(repoInfo) {
  const open = repoInfo.open_issues_count || 0;
  // GitHub API open_issues_count includes open PRs; approximate
  let status;
  if (open === 0)      status = 'green';
  else if (open < 50)  status = 'green';
  else if (open < 300) status = 'yellow';
  else                 status = 'red';
  return { open, status };
}

function analyzeStars(repoInfo) {
  const stars = repoInfo.stargazers_count || 0;
  let status;
  if (stars >= 1000)  status = 'green';
  else if (stars >= 100) status = 'yellow';
  else                   status = 'red';
  return { stars, forks: repoInfo.forks_count || 0, status };
}

function analyzeLicense(repoInfo) {
  const license = repoInfo.license;
  const name = license ? license.spdx_id || license.name : null;
  const status = name ? 'green' : 'red';
  return { name, status };
}

function analyzeReleases(releases) {
  if (!Array.isArray(releases) || releases.length === 0) return { count: 0, lastDays: null, status: 'yellow' };
  const lastDays = daysSince(releases[0].published_at);
  let status;
  if (lastDays <= 90)       status = 'green';
  else if (lastDays <= 365) status = 'yellow';
  else                      status = 'red';
  return { count: releases.length, lastDays, latestTag: releases[0].tag_name, status };
}

function analyzeCommunity(community, repoInfo) {
  // community/profile may be null for some repos
  const files = {
    readme:       community ? !!community.files?.readme : false,
    contributing: community ? !!community.files?.contributing : false,
    codeOfConduct:community ? !!community.files?.code_of_conduct : false,
    license:      !!repoInfo.license,
  };
  const score = Object.values(files).filter(Boolean).length;
  const status = score >= 3 ? 'green' : score >= 2 ? 'yellow' : 'red';
  return { files, score, status };
}

function analyzeContributors(contributorsResp) {
  // We fetched per_page=1; if result is array with items, repo has contributors
  // GitHub doesn't give total easily without pagination headers
  if (!Array.isArray(contributorsResp) || contributorsResp.length === 0) return { count: 'N/A', status: 'gray' };
  return { count: '1+', status: 'green' };
}

// --- Score calculation ---
function computeScore(activity, issues, stars, license, releases, community) {
  let score = 0;
  // Activity (30 pts)
  if (activity.status === 'green')  score += 30;
  else if (activity.status === 'yellow') score += 15;
  // Issues (15 pts)
  if (issues.status === 'green')  score += 15;
  else if (issues.status === 'yellow') score += 8;
  // Stars (20 pts)
  if (stars.status === 'green')  score += 20;
  else if (stars.status === 'yellow') score += 10;
  // License (10 pts)
  if (license.status === 'green') score += 10;
  // Releases (10 pts)
  if (releases.status === 'green')  score += 10;
  else if (releases.status === 'yellow') score += 5;
  // Community files (15 pts)
  score += Math.round((community.score / 4) * 15);
  return Math.min(100, score);
}

// --- Formatters ---
function printSection(title) {
  console.log('');
  console.log(bold(clr('cyan', `  ${title}`)));
  console.log(clr('gray', '  ' + '─'.repeat(44)));
}

function printRow(icon, label, value, note) {
  const noteStr = note ? clr('gray', `  (${note})`) : '';
  console.log(`  ${icon}  ${label.padEnd(22)} ${value}${noteStr}`);
}

function formatReport(slug, repoInfo, activity, issues, stars, license, releases, community) {
  const score = computeScore(activity, issues, stars, license, releases, community);
  const scoreCol = scoreColor(score);

  console.log('');
  console.log(bold(`  repo-health-cli — Health Report`));
  console.log(clr('gray',  `  ${'═'.repeat(46)}`));
  console.log(`  ${clr('cyan', bold(slug))}`);
  if (repoInfo.description) console.log(`  ${clr('gray', repoInfo.description)}`);
  console.log('');
  console.log(`  Overall Score: ${clr(scoreCol, bold(`${score}/100`))}  ${clr(scoreCol, score >= 75 ? '● Healthy' : score >= 45 ? '● Fair' : '● Needs Attention')}`);

  printSection('Activity');
  printRow(statusIcon(activity.status), 'Last push', clr(activity.status, activity.label));
  printRow(statusIcon('green'), 'Created', `${daysSince(repoInfo.created_at)}d ago`);
  printRow(statusIcon('green'), 'Default branch', repoInfo.default_branch || 'main');

  printSection('Popularity');
  printRow(statusIcon(stars.status), 'Stars', clr(stars.status, stars.stars.toLocaleString()));
  printRow(statusIcon('green'), 'Forks', stars.forks.toLocaleString());
  printRow(statusIcon('green'), 'Watchers', (repoInfo.subscribers_count || 0).toLocaleString());
  printRow(statusIcon('green'), 'Language', repoInfo.language || 'N/A');

  printSection('Issues & PRs');
  printRow(statusIcon(issues.status), 'Open issues/PRs', clr(issues.status, String(issues.open)),
    issues.open >= 300 ? 'high backlog' : issues.open >= 50 ? 'moderate' : 'healthy');

  printSection('Releases');
  if (releases.count === 0) {
    printRow(statusIcon('yellow'), 'Releases', clr('yellow', 'No releases found'));
  } else {
    printRow(statusIcon(releases.status), 'Latest release', clr(releases.status, releases.latestTag || 'N/A'),
      releases.lastDays !== null ? `${releases.lastDays}d ago` : undefined);
    printRow(statusIcon('green'), 'Recent releases', String(releases.count));
  }

  printSection('License');
  printRow(statusIcon(license.status), 'License', license.name ? clr('green', license.name) : clr('red', 'None'));

  printSection('Community Files');
  printRow(statusIcon(community.files.readme ? 'green' : 'red'),       'README',           community.files.readme ? clr('green','Present') : clr('red','Missing'));
  printRow(statusIcon(community.files.contributing ? 'green' : 'yellow'), 'CONTRIBUTING',  community.files.contributing ? clr('green','Present') : clr('yellow','Missing'));
  printRow(statusIcon(community.files.codeOfConduct ? 'green' : 'yellow'), 'CODE_OF_CONDUCT', community.files.codeOfConduct ? clr('green','Present') : clr('yellow','Missing'));

  console.log('');
  console.log(clr('gray', `  ${'─'.repeat(46)}`));
  console.log(`  ${clr('blue', `https://github.com/${slug}`)}`);
  console.log('');
}

function formatActivityReport(slug, repoInfo, activity) {
  console.log('');
  console.log(bold(`  Activity Report — ${slug}`));
  console.log('');
  printRow(statusIcon(activity.status), 'Last push', clr(activity.status, activity.label));
  printRow(statusIcon('green'), 'Default branch', repoInfo.default_branch || 'main');
  printRow(statusIcon('green'), 'Created', `${daysSince(repoInfo.created_at)}d ago`);
  console.log('');
}

function formatIssuesReport(slug, repoInfo, issues) {
  console.log('');
  console.log(bold(`  Issues Report — ${slug}`));
  console.log('');
  printRow(statusIcon(issues.status), 'Open issues/PRs', clr(issues.status, String(issues.open)));
  console.log('');
}

function formatCompare(results) {
  const [a, b] = results;
  console.log('');
  console.log(bold(`  repo-health-cli — Comparison`));
  console.log(clr('gray', `  ${'═'.repeat(50)}`));

  function cell(val, width) { return String(val).padStart(width); }
  const W = 18;
  console.log(`  ${'Metric'.padEnd(24)} ${a.slug.padStart(W)}  ${b.slug.padStart(W)}`);
  console.log(clr('gray', `  ${'─'.repeat(62)}`));

  function row(label, va, vb, higherBetter) {
    const numA = typeof va === 'number' ? va : null;
    const numB = typeof vb === 'number' ? vb : null;
    let ca = 'white', cb = 'white';
    if (numA !== null && numB !== null && numA !== numB) {
      if (higherBetter) {
        ca = numA > numB ? 'green' : 'red';
        cb = numB > numA ? 'green' : 'red';
      } else {
        ca = numA < numB ? 'green' : 'red';
        cb = numB < numA ? 'green' : 'red';
      }
    }
    console.log(`  ${label.padEnd(24)} ${clr(ca, cell(va, W))}  ${clr(cb, cell(vb, W))}`);
  }

  row('Stars',            a.stars.stars,       b.stars.stars,       true);
  row('Forks',            a.repoInfo.forks_count, b.repoInfo.forks_count, true);
  row('Open issues/PRs',  a.issues.open,       b.issues.open,       false);
  row('Days since push',  a.activity.days ?? 'N/A', b.activity.days ?? 'N/A', false);
  row('Score',            a.score,             b.score,             true);
  row('License',          a.license.name || 'None', b.license.name || 'None', null);
  row('Language',         a.repoInfo.language || 'N/A', b.repoInfo.language || 'N/A', null);
  row('Latest release',   a.releases.latestTag || 'None', b.releases.latestTag || 'None', null);

  console.log('');
  const winner = a.score > b.score ? a.slug : b.score > a.score ? b.slug : 'Tie';
  const winColor = a.score !== b.score ? 'green' : 'yellow';
  console.log(`  ${bold('Winner:')} ${clr(winColor, winner)}`);
  console.log('');
}

// --- Arg parsing ---
function parseArgs(args) {
  // strip node + script
  const raw = args.slice(2);
  const opts = { repos: [], check: null, json: false, compare: null, help: false };
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i];
    if (a === '--help' || a === '-h') { opts.help = true; }
    else if (a === '--json') { opts.json = true; }
    else if (a === '--check' && raw[i+1]) { opts.check = raw[++i]; }
    else if (a === '--compare' && raw[i+1]) { opts.compare = raw[++i]; }
    else if (!a.startsWith('-')) { opts.repos.push(a); }
  }
  return opts;
}

function printHelp() {
  console.log(`
${bold('repo-health-cli')} — GitHub Repository Health Checker

${bold('Usage:')}
  repo-health <owner/repo>                    Full health report
  repo-health <owner/repo> --check activity   Activity check only
  repo-health <owner/repo> --check issues     Issues check only
  repo-health <owner/repo> --json             JSON output (for CI)
  repo-health --compare owner/a,owner/b       Compare two repositories

${bold('Environment:')}
  GITHUB_TOKEN   Set to avoid rate limits (60 req/hr unauthenticated)

${bold('Examples:')}
  repo-health facebook/react
  repo-health facebook/react --check activity
  repo-health vuejs/vue --json
  repo-health --compare facebook/react,vuejs/vue

${bold('Exit codes:')}  0 = healthy (score ≥75), 1 = fair (≥45), 2 = needs attention
`);
}

// --- Main ---
async function main() {
  const opts = parseArgs(argv);
  const token = process.env.GITHUB_TOKEN || null;

  if (opts.help || (opts.repos.length === 0 && !opts.compare)) {
    printHelp();
    process.exit(0);
  }

  // Compare mode
  if (opts.compare) {
    const parts = opts.compare.split(',').map(s => s.trim()).filter(Boolean);
    if (parts.length !== 2) {
      console.error(clr('red', 'Error: --compare requires exactly two repos: owner/a,owner/b'));
      process.exit(1);
    }
    const results = [];
    for (const slug of parts) {
      const [owner, repo] = slug.split('/');
      if (!owner || !repo) { console.error(clr('red', `Invalid repo: ${slug}`)); process.exit(1); }
      try {
        const { repoInfo, releases, contributors, community } = await fetchRepoData(owner, repo, token);
        const activity = analyzeActivity(repoInfo);
        const issues   = analyzeIssues(repoInfo);
        const stars    = analyzeStars(repoInfo);
        const license  = analyzeLicense(repoInfo);
        const rel      = analyzeReleases(releases);
        const comm     = analyzeCommunity(community, repoInfo);
        const score    = computeScore(activity, issues, stars, license, rel, comm);
        results.push({ slug, repoInfo, activity, issues, stars, license, releases: rel, community: comm, score });
      } catch (e) {
        console.error(clr('red', `Error fetching ${slug}: ${e.message}`));
        process.exit(1);
      }
    }
    if (opts.json) {
      console.log(JSON.stringify(results.map(r => ({ slug: r.slug, score: r.score,
        stars: r.stars.stars, forks: r.repoInfo.forks_count, openIssues: r.issues.open,
        daysSincePush: r.activity.days, license: r.license.name })), null, 2));
    } else {
      formatCompare(results);
    }
    process.exit(0);
  }

  // Single repo mode
  const slug = opts.repos[0];
  const [owner, repo] = slug.split('/');
  if (!owner || !repo) {
    console.error(clr('red', `Invalid repo format. Use: owner/repo`));
    process.exit(1);
  }

  try {
    const { repoInfo, releases, contributors, community } = await fetchRepoData(owner, repo, token);
    const activity = analyzeActivity(repoInfo);
    const issues   = analyzeIssues(repoInfo);
    const stars    = analyzeStars(repoInfo);
    const license  = analyzeLicense(repoInfo);
    const rel      = analyzeReleases(releases);
    const comm     = analyzeCommunity(community, repoInfo);
    const score    = computeScore(activity, issues, stars, license, rel, comm);

    if (opts.json) {
      console.log(JSON.stringify({
        repo: slug, score,
        activity: { daysSincePush: activity.days, status: activity.status },
        issues:   { open: issues.open, status: issues.status },
        stars:    { count: stars.stars, forks: stars.forks, status: stars.status },
        license:  { name: license.name, status: license.status },
        releases: { count: rel.count, latestTag: rel.latestTag, daysSinceLast: rel.lastDays, status: rel.status },
        community:{ readme: comm.files.readme, contributing: comm.files.contributing,
                    codeOfConduct: comm.files.codeOfConduct, score: comm.score }
      }, null, 2));
      process.exit(score >= 75 ? 0 : score >= 45 ? 1 : 2);
    }

    if (opts.check === 'activity') {
      formatActivityReport(slug, repoInfo, activity);
    } else if (opts.check === 'issues') {
      formatIssuesReport(slug, repoInfo, issues);
    } else {
      formatReport(slug, repoInfo, activity, issues, stars, license, rel, comm);
    }

    process.exit(score >= 75 ? 0 : score >= 45 ? 1 : 2);

  } catch (e) {
    console.error('');
    console.error(clr('red', `  Error: ${e.message}`));
    console.error('');
    process.exit(1);
  }
}

main();
