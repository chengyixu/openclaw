#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import boxen from 'boxen';
import fetch from 'node-fetch';

// ── Types ──────────────────────────────────────────────────────────────────

interface RepoData {
  full_name: string;
  name: string;
  description: string | null;
  stargazers_count: number;
  forks_count: number;
  watchers_count: number;
  open_issues_count: number;
  language: string | null;
  license: { spdx_id: string; name: string } | null;
  updated_at: string;
  clone_url: string;
  html_url: string;
  owner: {
    login: string;
    avatar_url: string;
  };
  topics?: string[];
  homepage: string | null;
  default_branch: string;
  archived: boolean;
  fork: boolean;
  size: number;
}

// ── Language Colors ────────────────────────────────────────────────────────

const LANG_COLORS: Record<string, string> = {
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
  Scala: '#c22d40',
  Shell: '#89e051',
  Lua: '#000080',
  Haskell: '#5e5086',
  Elixir: '#6e4a7e',
  Clojure: '#db5855',
  R: '#198CE7',
  Vue: '#41b883',
  HTML: '#e34c26',
  CSS: '#563d7c',
  SCSS: '#c6538c',
  Vim: '#199f4b',
  Zig: '#ec915c',
  Nix: '#7e7eff',
  OCaml: '#3be133',
  Perl: '#0298c3',
  Jupyter: '#DA5B0B',
};

// ── Helpers ────────────────────────────────────────────────────────────────

function formatNumber(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'k';
  return n.toString();
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

function formatSize(kb: number): string {
  if (kb >= 1_000_000) return (kb / 1_000_000).toFixed(1) + ' GB';
  if (kb >= 1_000) return (kb / 1_000).toFixed(1) + ' MB';
  return kb + ' KB';
}

function langColor(lang: string): chalk.Chalk {
  const hex = LANG_COLORS[lang];
  if (hex) return chalk.hex(hex);
  return chalk.white;
}

function langDot(lang: string): string {
  const color = langColor(lang);
  return color('\u25CF');
}

function padRight(str: string, len: number): string {
  // Strip ANSI codes for length calculation
  const stripped = str.replace(/\u001b\[[0-9;]*m/g, '');
  const diff = len - stripped.length;
  if (diff <= 0) return str;
  return str + ' '.repeat(diff);
}

function truncate(str: string, max: number): string {
  if (str.length <= max) return str;
  return str.slice(0, max - 3) + '...';
}

// ── API ────────────────────────────────────────────────────────────────────

async function fetchRepo(slug: string): Promise<RepoData> {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  const headers: Record<string, string> = {
    'Accept': 'application/vnd.github+json',
    'User-Agent': 'repocard-cli/1.0',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`https://api.github.com/repos/${slug}`, { headers });
  if (!res.ok) {
    if (res.status === 404) {
      throw new Error(`Repository '${slug}' not found.`);
    }
    if (res.status === 403) {
      throw new Error('GitHub API rate limit exceeded. Set GITHUB_TOKEN to increase the limit.');
    }
    throw new Error(`GitHub API error: ${res.status} ${res.statusText}`);
  }
  return (await res.json()) as RepoData;
}

// ── Card Renderers ─────────────────────────────────────────────────────────

function renderFullCard(repo: RepoData): string {
  const width = 56;
  const sep = chalk.dim('─'.repeat(width));

  const lines: string[] = [];

  // Title
  const nameStr = chalk.bold.cyan(repo.owner.login) + chalk.dim('/') + chalk.bold.white(repo.name);
  lines.push(nameStr);

  // Badges
  const badges: string[] = [];
  if (repo.archived) badges.push(chalk.bgYellow.black(' ARCHIVED '));
  if (repo.fork) badges.push(chalk.bgBlue.white(' FORK '));
  if (badges.length > 0) lines.push(badges.join(' '));

  // Description
  if (repo.description) {
    lines.push('');
    const desc = truncate(repo.description, width);
    lines.push(chalk.dim.italic(desc));
  }

  lines.push('');
  lines.push(sep);
  lines.push('');

  // Stats row
  const stats = [
    chalk.yellow('\u2605 ') + chalk.bold(formatNumber(repo.stargazers_count)) + chalk.dim(' stars'),
    chalk.blue('\u2442 ') + chalk.bold(formatNumber(repo.forks_count)) + chalk.dim(' forks'),
    chalk.green('\u25C9 ') + chalk.bold(formatNumber(repo.watchers_count)) + chalk.dim(' watchers'),
    chalk.red('\u25CB ') + chalk.bold(formatNumber(repo.open_issues_count)) + chalk.dim(' issues'),
  ];
  lines.push(stats.join('  '));

  lines.push('');
  lines.push(sep);
  lines.push('');

  // Details
  if (repo.language) {
    lines.push(chalk.dim('  Language   ') + langDot(repo.language) + ' ' + langColor(repo.language)(repo.language));
  }
  if (repo.license) {
    lines.push(chalk.dim('  License    ') + chalk.white(repo.license.spdx_id || repo.license.name));
  }
  lines.push(chalk.dim('  Size       ') + chalk.white(formatSize(repo.size)));
  lines.push(chalk.dim('  Branch     ') + chalk.white(repo.default_branch));
  lines.push(chalk.dim('  Updated    ') + chalk.white(formatDate(repo.updated_at)));

  if (repo.homepage) {
    lines.push(chalk.dim('  Website    ') + chalk.blue.underline(repo.homepage));
  }

  // Topics
  if (repo.topics && repo.topics.length > 0) {
    lines.push('');
    const topicStr = repo.topics.slice(0, 8).map(t => chalk.bgBlue.white(` ${t} `)).join(' ');
    lines.push(topicStr);
  }

  lines.push('');
  lines.push(sep);
  lines.push('');

  // Clone command
  lines.push(chalk.dim('  Clone:'));
  lines.push('  ' + chalk.green(`git clone ${repo.clone_url}`));
  lines.push('');
  lines.push('  ' + chalk.dim(repo.html_url));

  const content = lines.join('\n');

  return boxen(content, {
    padding: 1,
    margin: 1,
    borderStyle: 'round',
    borderColor: 'cyan',
    title: '\u2587\u2587 repocard',
    titleAlignment: 'center',
  });
}

function renderMinimalCard(repo: RepoData): string {
  const name = chalk.bold.cyan(repo.full_name);
  const stars = chalk.yellow('\u2605 ' + formatNumber(repo.stargazers_count));
  const forks = chalk.blue('\u2442 ' + formatNumber(repo.forks_count));
  const lang = repo.language ? langDot(repo.language) + ' ' + langColor(repo.language)(repo.language) : '';
  const license = repo.license ? chalk.dim('[' + repo.license.spdx_id + ']') : '';
  const desc = repo.description ? chalk.dim(' - ' + truncate(repo.description, 50)) : '';

  return `${name}${desc}  ${stars}  ${forks}  ${lang}  ${license}`;
}

function renderCompareCards(a: RepoData, b: RepoData): string {
  const width = 36;

  function col(repo: RepoData): string[] {
    const lines: string[] = [];
    lines.push(chalk.bold.cyan(truncate(repo.full_name, width)));
    lines.push('');
    if (repo.description) {
      lines.push(chalk.dim(truncate(repo.description, width)));
    } else {
      lines.push(chalk.dim('(no description)'));
    }
    lines.push('');
    lines.push(chalk.yellow('\u2605 ') + padRight(chalk.bold(formatNumber(repo.stargazers_count)) + chalk.dim(' stars'), 20));
    lines.push(chalk.blue('\u2442 ') + padRight(chalk.bold(formatNumber(repo.forks_count)) + chalk.dim(' forks'), 20));
    lines.push(chalk.green('\u25C9 ') + padRight(chalk.bold(formatNumber(repo.watchers_count)) + chalk.dim(' watchers'), 20));
    lines.push(chalk.red('\u25CB ') + padRight(chalk.bold(formatNumber(repo.open_issues_count)) + chalk.dim(' issues'), 20));
    lines.push('');
    if (repo.language) {
      lines.push(langDot(repo.language) + ' ' + langColor(repo.language)(repo.language));
    } else {
      lines.push(chalk.dim('(no language)'));
    }
    lines.push(chalk.dim('License: ') + (repo.license ? repo.license.spdx_id : 'None'));
    lines.push(chalk.dim('Updated: ') + formatDate(repo.updated_at));
    return lines;
  }

  const leftLines = col(a);
  const rightLines = col(b);
  const maxLen = Math.max(leftLines.length, rightLines.length);

  const divider = chalk.dim(' \u2502 ');
  const combined: string[] = [];

  for (let i = 0; i < maxLen; i++) {
    const left = padRight(leftLines[i] || '', width);
    const right = rightLines[i] || '';
    combined.push(left + divider + right);
  }

  // Winner summary
  combined.push('');
  combined.push(chalk.dim('─'.repeat(width * 2 + 3)));
  combined.push('');

  const comparisons: string[] = [];
  if (a.stargazers_count > b.stargazers_count) {
    comparisons.push(chalk.yellow('\u2605 ') + chalk.bold(a.full_name) + chalk.dim(' has more stars'));
  } else if (b.stargazers_count > a.stargazers_count) {
    comparisons.push(chalk.yellow('\u2605 ') + chalk.bold(b.full_name) + chalk.dim(' has more stars'));
  }
  if (a.forks_count > b.forks_count) {
    comparisons.push(chalk.blue('\u2442 ') + chalk.bold(a.full_name) + chalk.dim(' has more forks'));
  } else if (b.forks_count > a.forks_count) {
    comparisons.push(chalk.blue('\u2442 ') + chalk.bold(b.full_name) + chalk.dim(' has more forks'));
  }
  combined.push(...comparisons);

  const content = combined.join('\n');

  return boxen(content, {
    padding: 1,
    margin: 1,
    borderStyle: 'round',
    borderColor: 'magenta',
    title: '\u2587\u2587 repocard compare',
    titleAlignment: 'center',
  });
}

// ── SVG Generator ──────────────────────────────────────────────────────────

function generateSVG(repo: RepoData): string {
  const langHex = (repo.language && LANG_COLORS[repo.language]) || '#888888';

  const descLines: string[] = [];
  if (repo.description) {
    const words = repo.description.split(' ');
    let line = '';
    for (const word of words) {
      if ((line + ' ' + word).length > 55) {
        descLines.push(line.trim());
        line = word;
      } else {
        line += ' ' + word;
      }
    }
    if (line.trim()) descLines.push(line.trim());
  }

  const descSVG = descLines
    .slice(0, 3)
    .map((l, i) => `<text x="25" y="${95 + i * 20}" fill="#8b949e" font-size="13">${escXml(l)}</text>`)
    .join('\n    ');

  const statsY = 95 + Math.max(descLines.length, 1) * 20 + 15;
  const detailsY = statsY + 40;
  const totalHeight = detailsY + 60;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="${totalHeight}" viewBox="0 0 480 ${totalHeight}">
  <defs>
    <style>
      @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&amp;display=swap');
      text { font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
    </style>
  </defs>
  <rect width="480" height="${totalHeight}" rx="12" ry="12" fill="#0d1117" stroke="#30363d" stroke-width="1"/>

  <!-- Title -->
  <text x="25" y="40" font-size="11" fill="#8b949e">${escXml(repo.owner.login)} /</text>
  <text x="25" y="65" font-size="22" font-weight="700" fill="#58a6ff">${escXml(repo.name)}</text>

  <!-- Description -->
  ${descSVG}

  <!-- Stats -->
  <text x="25" y="${statsY}" font-size="13" fill="#f0c674">\u2605 ${formatNumber(repo.stargazers_count)}</text>
  <text x="110" y="${statsY}" font-size="13" fill="#58a6ff">\u2442 ${formatNumber(repo.forks_count)}</text>
  <text x="195" y="${statsY}" font-size="13" fill="#f85149">\u25CB ${formatNumber(repo.open_issues_count)} issues</text>

  <!-- Language -->
  <circle cx="32" cy="${detailsY - 4}" r="6" fill="${langHex}"/>
  <text x="45" y="${detailsY}" font-size="13" fill="#c9d1d9">${escXml(repo.language || 'Unknown')}</text>

  <!-- License -->
  <text x="180" y="${detailsY}" font-size="13" fill="#8b949e">${escXml(repo.license ? repo.license.spdx_id : 'No License')}</text>

  <!-- Updated -->
  <text x="300" y="${detailsY}" font-size="12" fill="#484f58">Updated ${formatDate(repo.updated_at)}</text>
</svg>`;
}

function escXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ── CLI ────────────────────────────────────────────────────────────────────

const program = new Command();

program
  .name('repocard')
  .description('Generate beautiful terminal cards for GitHub repos')
  .version('1.0.0')
  .argument('<repo>', 'GitHub repo in owner/name format')
  .option('--json', 'Output raw repo data as JSON')
  .option('--minimal', 'Compact one-line output')
  .option('--compare <repo>', 'Compare side-by-side with another repo')
  .option('--svg', 'Output card as SVG markup')
  .option('--svg-file <path>', 'Save card as SVG file')
  .action(async (repoSlug: string, options: any) => {
    try {
      // Validate format
      if (!/^[\w.-]+\/[\w.-]+$/.test(repoSlug)) {
        console.error(chalk.red('Error: Invalid repo format. Use owner/name (e.g., facebook/react)'));
        process.exit(1);
      }

      const repo = await fetchRepo(repoSlug);

      // JSON output
      if (options.json) {
        console.log(JSON.stringify(repo, null, 2));
        return;
      }

      // SVG output
      if (options.svg || options.svgFile) {
        const svg = generateSVG(repo);
        if (options.svgFile) {
          const fs = await import('fs');
          fs.writeFileSync(options.svgFile, svg, 'utf-8');
          console.log(chalk.green(`SVG saved to ${options.svgFile}`));
        } else {
          console.log(svg);
        }
        return;
      }

      // Compare mode
      if (options.compare) {
        if (!/^[\w.-]+\/[\w.-]+$/.test(options.compare)) {
          console.error(chalk.red('Error: Invalid compare repo format. Use owner/name'));
          process.exit(1);
        }
        const other = await fetchRepo(options.compare);
        console.log(renderCompareCards(repo, other));
        return;
      }

      // Minimal mode
      if (options.minimal) {
        console.log(renderMinimalCard(repo));
        return;
      }

      // Default: full card
      console.log(renderFullCard(repo));
    } catch (err: any) {
      console.error(chalk.red('Error: ' + err.message));
      process.exit(1);
    }
  });

program.parse();
