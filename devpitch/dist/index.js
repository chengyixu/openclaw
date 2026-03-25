#!/usr/bin/env node
"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const commander_1 = require("commander");
const https = __importStar(require("https"));
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const VERSION = "1.0.0";
// ─── HTTP Fetch ──────────────────────────────────────────────────────────────
function fetchJSON(url) {
    return new Promise((resolve, reject) => {
        const options = {
            headers: {
                "User-Agent": "devpitch-cli",
                Accept: "application/vnd.github.v3+json",
            },
        };
        https
            .get(url, options, (res) => {
            if (res.statusCode === 403) {
                reject(new Error("GitHub API rate limit exceeded. Try again later or use a token."));
                return;
            }
            if (res.statusCode === 404) {
                reject(new Error(`GitHub user not found (404) for URL: ${url}`));
                return;
            }
            if (res.statusCode && res.statusCode >= 300) {
                reject(new Error(`HTTP ${res.statusCode} for ${url}`));
                return;
            }
            let data = "";
            res.on("data", (chunk) => (data += chunk));
            res.on("end", () => {
                try {
                    resolve(JSON.parse(data));
                }
                catch {
                    reject(new Error("Failed to parse GitHub API response"));
                }
            });
        })
            .on("error", reject);
    });
}
// ─── GitHub Data Fetching ────────────────────────────────────────────────────
async function fetchGitHubData(username) {
    console.log(`  Fetching profile for @${username}...`);
    const user = await fetchJSON(`https://api.github.com/users/${username}`);
    console.log(`  Fetching repositories...`);
    // Fetch up to 100 repos sorted by stars
    const repos = await fetchJSON(`https://api.github.com/users/${username}/repos?per_page=100&sort=stars&direction=desc&type=owner`);
    // Filter out forks
    const ownRepos = repos.filter((r) => !r.fork);
    // Compute language stats
    const languages = {};
    for (const repo of ownRepos) {
        if (repo.language) {
            languages[repo.language] = (languages[repo.language] || 0) + 1;
        }
    }
    const totalStars = ownRepos.reduce((s, r) => s + r.stargazers_count, 0);
    const totalForks = ownRepos.reduce((s, r) => s + r.forks_count, 0);
    return { user, repos: ownRepos, languages, totalStars, totalForks };
}
// ─── Theme Definitions ──────────────────────────────────────────────────────
function getThemeCSS(theme) {
    const themes = {
        minimal: `
      :root {
        --bg: #ffffff;
        --bg-secondary: #f8f9fa;
        --bg-card: #ffffff;
        --text: #1a1a2e;
        --text-secondary: #6c757d;
        --accent: #0066ff;
        --accent-light: #e8f0fe;
        --border: #e9ecef;
        --shadow: rgba(0,0,0,0.06);
        --tag-bg: #f0f0f0;
        --tag-text: #555;
        --gradient-start: #0066ff;
        --gradient-end: #00c6ff;
        --star-color: #f5a623;
        --fork-color: #6c757d;
      }
    `,
        dark: `
      :root {
        --bg: #0d1117;
        --bg-secondary: #161b22;
        --bg-card: #1c2333;
        --text: #e6edf3;
        --text-secondary: #8b949e;
        --accent: #58a6ff;
        --accent-light: #1a3a5c;
        --border: #30363d;
        --shadow: rgba(0,0,0,0.3);
        --tag-bg: #21262d;
        --tag-text: #8b949e;
        --gradient-start: #58a6ff;
        --gradient-end: #a371f7;
        --star-color: #e3b341;
        --fork-color: #8b949e;
      }
    `,
        colorful: `
      :root {
        --bg: #fefefe;
        --bg-secondary: #f5f0ff;
        --bg-card: #ffffff;
        --text: #2d2b55;
        --text-secondary: #7c7a9c;
        --accent: #7c3aed;
        --accent-light: #ede9fe;
        --border: #e5dff8;
        --shadow: rgba(124,58,237,0.08);
        --tag-bg: #fce7f3;
        --tag-text: #9d174d;
        --gradient-start: #7c3aed;
        --gradient-end: #ec4899;
        --star-color: #f59e0b;
        --fork-color: #7c7a9c;
      }
    `,
    };
    return themes[theme];
}
// ─── Language Color Map ─────────────────────────────────────────────────────
const LANG_COLORS = {
    JavaScript: "#f1e05a",
    TypeScript: "#3178c6",
    Python: "#3572A5",
    Java: "#b07219",
    Go: "#00ADD8",
    Rust: "#dea584",
    "C++": "#f34b7d",
    C: "#555555",
    "C#": "#178600",
    Ruby: "#701516",
    PHP: "#4F5D95",
    Swift: "#F05138",
    Kotlin: "#A97BFF",
    Dart: "#00B4AB",
    Shell: "#89e051",
    HTML: "#e34c26",
    CSS: "#563d7c",
    Vue: "#41b883",
    Svelte: "#ff3e00",
    Lua: "#000080",
    R: "#198CE7",
    Scala: "#c22d40",
    Elixir: "#6e4a7e",
    Haskell: "#5e5086",
    Clojure: "#db5855",
    Zig: "#ec915c",
    Nim: "#ffc200",
    OCaml: "#3be133",
    Jupyter: "#DA5B0B",
    "Jupyter Notebook": "#DA5B0B",
    Dockerfile: "#384d54",
    Makefile: "#427819",
    Nix: "#7e7eff",
};
function getLangColor(lang) {
    return LANG_COLORS[lang] || "#8b949e";
}
// ─── HTML Generation ─────────────────────────────────────────────────────────
function generateHTML(data, theme) {
    const { user, repos, languages, totalStars, totalForks } = data;
    const topRepos = repos.slice(0, 8);
    const displayName = user.name || user.login;
    // Sort languages by count
    const sortedLangs = Object.entries(languages).sort((a, b) => b[1] - a[1]);
    const totalLangCount = sortedLangs.reduce((s, [, c]) => s + c, 0);
    // Language bar segments
    const langBarSegments = sortedLangs
        .map(([lang, count]) => {
        const pct = ((count / totalLangCount) * 100).toFixed(1);
        return `<div class="lang-bar-segment" style="width:${pct}%;background:${getLangColor(lang)}" title="${lang} ${pct}%"></div>`;
    })
        .join("");
    // Language legend
    const langLegend = sortedLangs
        .slice(0, 10)
        .map(([lang, count]) => {
        const pct = ((count / totalLangCount) * 100).toFixed(1);
        return `<span class="lang-item"><span class="lang-dot" style="background:${getLangColor(lang)}"></span>${lang} <span class="lang-pct">${pct}%</span></span>`;
    })
        .join("");
    // Repo cards
    const repoCards = topRepos
        .map((repo) => {
        const langDot = repo.language
            ? `<span class="lang-dot" style="background:${getLangColor(repo.language)}"></span><span>${repo.language}</span>`
            : "";
        const topics = (repo.topics || [])
            .slice(0, 3)
            .map((t) => `<span class="topic-tag">${t}</span>`)
            .join("");
        return `
      <a href="${repo.html_url}" target="_blank" rel="noopener" class="repo-card">
        <div class="repo-header">
          <svg class="repo-icon" viewBox="0 0 16 16" width="16" height="16"><path fill="currentColor" d="M2 2.5A2.5 2.5 0 014.5 0h8.75a.75.75 0 01.75.75v12.5a.75.75 0 01-.75.75h-2.5a.75.75 0 110-1.5h1.75v-2h-8a1 1 0 00-.714 1.7.75.75 0 01-1.072 1.05A2.495 2.495 0 012 11.5v-9zm10.5-1h-8a1 1 0 00-1 1v6.708A2.486 2.486 0 014.5 9h8V1.5zm-8 11a1 1 0 100-2 1 1 0 000 2z"></path></svg>
          <h3 class="repo-name">${repo.name}</h3>
        </div>
        <p class="repo-desc">${repo.description || "No description"}</p>
        ${topics ? `<div class="repo-topics">${topics}</div>` : ""}
        <div class="repo-meta">
          <span class="repo-lang">${langDot}</span>
          <span class="repo-stat" title="Stars">
            <svg viewBox="0 0 16 16" width="14" height="14"><path fill="var(--star-color)" d="M8 .25a.75.75 0 01.673.418l1.882 3.815 4.21.612a.75.75 0 01.416 1.279l-3.046 2.97.719 4.192a.75.75 0 01-1.088.791L8 12.347l-3.766 1.98a.75.75 0 01-1.088-.79l.72-4.194L.818 6.374a.75.75 0 01.416-1.28l4.21-.611L7.327.668A.75.75 0 018 .25z"></path></svg>
            ${repo.stargazers_count.toLocaleString()}
          </span>
          <span class="repo-stat" title="Forks">
            <svg viewBox="0 0 16 16" width="14" height="14"><path fill="var(--fork-color)" d="M5 3.25a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm0 2.122a2.25 2.25 0 10-1.5 0v.878A2.25 2.25 0 005.75 8.5h1.5v2.128a2.251 2.251 0 101.5 0V8.5h1.5a2.25 2.25 0 002.25-2.25v-.878a2.25 2.25 0 10-1.5 0v.878a.75.75 0 01-.75.75h-4.5A.75.75 0 015 6.25v-.878zm3.75 7.378a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm3-8.75a.75.75 0 100-1.5.75.75 0 000 1.5z"></path></svg>
            ${repo.forks_count.toLocaleString()}
          </span>
        </div>
      </a>`;
    })
        .join("\n");
    // Contribution graph placeholder (simulated heatmap)
    const contributionGrid = generateContributionGrid();
    const memberSince = new Date(user.created_at).getFullYear();
    const locationHTML = user.location
        ? `<span class="info-item"><svg viewBox="0 0 16 16" width="14" height="14"><path fill="currentColor" d="M11.536 3.464a5 5 0 010 7.072L8 14.07l-3.536-3.535a5 5 0 117.072-7.072v.001zm-1.06 1.06a3.5 3.5 0 10-4.95 0L8 6.939l2.475-2.414zM8 8.5a1.5 1.5 0 100-3 1.5 1.5 0 000 3z"></path></svg>${user.location}</span>`
        : "";
    const blogHTML = user.blog
        ? `<span class="info-item"><svg viewBox="0 0 16 16" width="14" height="14"><path fill="currentColor" d="M7.775 3.275a.75.75 0 001.06 1.06l1.25-1.25a2 2 0 112.83 2.83l-2.5 2.5a2 2 0 01-2.83 0 .75.75 0 00-1.06 1.06 3.5 3.5 0 004.95 0l2.5-2.5a3.5 3.5 0 00-4.95-4.95l-1.25 1.25zm-4.69 9.64a2 2 0 010-2.83l2.5-2.5a2 2 0 012.83 0 .75.75 0 001.06-1.06 3.5 3.5 0 00-4.95 0l-2.5 2.5a3.5 3.5 0 004.95 4.95l1.25-1.25a.75.75 0 00-1.06-1.06l-1.25 1.25a2 2 0 01-2.83 0z"></path></svg><a href="${user.blog.startsWith("http") ? user.blog : "https://" + user.blog}" target="_blank" rel="noopener">${user.blog}</a></span>`
        : "";
    const companyHTML = user.company
        ? `<span class="info-item"><svg viewBox="0 0 16 16" width="14" height="14"><path fill="currentColor" d="M1.5 14.25c0 .138.112.25.25.25H4v-1.25a.75.75 0 01.75-.75h2.5a.75.75 0 01.75.75v1.25h2.25a.25.25 0 00.25-.25V1.75a.25.25 0 00-.25-.25h-8.5a.25.25 0 00-.25.25v12.5zM1.75 0A1.75 1.75 0 000 1.75v12.5C0 15.216.784 16 1.75 16h8.5A1.75 1.75 0 0012 14.25V1.75A1.75 1.75 0 0010.25 0h-8.5zM3 3.75A.75.75 0 013.75 3h.5a.75.75 0 010 1.5h-.5A.75.75 0 013 3.75zM3.75 6a.75.75 0 000 1.5h.5a.75.75 0 000-1.5h-.5zM3 9.75A.75.75 0 013.75 9h.5a.75.75 0 010 1.5h-.5A.75.75 0 013 9.75zM7.75 3a.75.75 0 000 1.5h.5a.75.75 0 000-1.5h-.5zM7 6.75A.75.75 0 017.75 6h.5a.75.75 0 010 1.5h-.5A.75.75 0 017 6.75zM7.75 9a.75.75 0 000 1.5h.5a.75.75 0 000-1.5h-.5z"></path></svg>${user.company}</span>`
        : "";
    const twitterHTML = user.twitter_username
        ? `<span class="info-item"><svg viewBox="0 0 24 24" width="14" height="14"><path fill="currentColor" d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"></path></svg><a href="https://twitter.com/${user.twitter_username}" target="_blank" rel="noopener">@${user.twitter_username}</a></span>`
        : "";
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${displayName} — Developer Portfolio</title>
<meta name="description" content="Developer portfolio for ${displayName}. ${user.bio || ""}">
<meta name="generator" content="devpitch">
<style>
${getThemeCSS(theme)}

* { margin: 0; padding: 0; box-sizing: border-box; }

body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
  background: var(--bg);
  color: var(--text);
  line-height: 1.6;
  min-height: 100vh;
}

.container {
  max-width: 960px;
  margin: 0 auto;
  padding: 0 24px;
}

/* Header / Hero */
.hero {
  padding: 64px 0 48px;
  text-align: center;
  position: relative;
}

.hero::before {
  content: '';
  position: absolute;
  top: 0; left: 0; right: 0;
  height: 200px;
  background: linear-gradient(135deg, var(--gradient-start), var(--gradient-end));
  opacity: 0.07;
  z-index: 0;
}

.hero > * { position: relative; z-index: 1; }

.avatar {
  width: 120px;
  height: 120px;
  border-radius: 50%;
  border: 4px solid var(--bg-card);
  box-shadow: 0 4px 24px var(--shadow);
  margin-bottom: 20px;
}

.hero h1 {
  font-size: 2rem;
  font-weight: 700;
  margin-bottom: 6px;
  background: linear-gradient(135deg, var(--gradient-start), var(--gradient-end));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.hero .username {
  color: var(--text-secondary);
  font-size: 1rem;
  margin-bottom: 12px;
}

.hero .bio {
  color: var(--text-secondary);
  font-size: 1.05rem;
  max-width: 560px;
  margin: 0 auto 16px;
}

.info-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 16px;
  margin-bottom: 8px;
}

.info-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--text-secondary);
  font-size: 0.9rem;
}

.info-item a {
  color: var(--accent);
  text-decoration: none;
}

.info-item a:hover { text-decoration: underline; }

/* Stats */
.stats-row {
  display: flex;
  justify-content: center;
  gap: 32px;
  padding: 28px 0;
  border-top: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
  margin: 24px 0;
}

.stat-item {
  text-align: center;
}

.stat-value {
  font-size: 1.6rem;
  font-weight: 700;
  color: var(--text);
}

.stat-label {
  font-size: 0.8rem;
  color: var(--text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

/* Section headings */
.section-title {
  font-size: 1.3rem;
  font-weight: 600;
  margin: 40px 0 20px;
  padding-bottom: 8px;
  border-bottom: 2px solid var(--accent);
  display: inline-block;
}

/* Repo Grid */
.repo-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(420px, 1fr));
  gap: 16px;
  margin-bottom: 40px;
}

.repo-card {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 20px;
  text-decoration: none;
  color: var(--text);
  transition: all 0.2s ease;
  display: flex;
  flex-direction: column;
}

.repo-card:hover {
  border-color: var(--accent);
  box-shadow: 0 4px 16px var(--shadow);
  transform: translateY(-2px);
}

.repo-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.repo-icon { color: var(--text-secondary); flex-shrink: 0; }

.repo-name {
  font-size: 1rem;
  font-weight: 600;
  color: var(--accent);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.repo-desc {
  color: var(--text-secondary);
  font-size: 0.875rem;
  margin-bottom: 12px;
  flex: 1;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.repo-topics {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 12px;
}

.topic-tag {
  background: var(--accent-light);
  color: var(--accent);
  font-size: 0.75rem;
  padding: 2px 10px;
  border-radius: 20px;
}

.repo-meta {
  display: flex;
  align-items: center;
  gap: 16px;
  font-size: 0.8rem;
  color: var(--text-secondary);
}

.repo-lang {
  display: flex;
  align-items: center;
  gap: 4px;
}

.repo-stat {
  display: flex;
  align-items: center;
  gap: 3px;
}

/* Language section */
.lang-bar {
  display: flex;
  height: 10px;
  border-radius: 5px;
  overflow: hidden;
  margin-bottom: 12px;
}

.lang-bar-segment {
  transition: width 0.3s ease;
  min-width: 2px;
}

.lang-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 40px;
}

.lang-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 0.85rem;
  color: var(--text-secondary);
}

.lang-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  display: inline-block;
  flex-shrink: 0;
}

.lang-pct {
  font-weight: 600;
  color: var(--text);
}

/* Contribution grid */
.contrib-section {
  margin-bottom: 48px;
}

.contrib-grid {
  display: flex;
  gap: 3px;
  overflow-x: auto;
  padding: 8px 0;
}

.contrib-week {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.contrib-day {
  width: 12px;
  height: 12px;
  border-radius: 2px;
  background: var(--bg-secondary);
  border: 1px solid var(--border);
}

.contrib-day.level-1 { background: color-mix(in srgb, var(--accent) 25%, var(--bg-secondary)); border-color: transparent; }
.contrib-day.level-2 { background: color-mix(in srgb, var(--accent) 50%, var(--bg-secondary)); border-color: transparent; }
.contrib-day.level-3 { background: color-mix(in srgb, var(--accent) 75%, var(--bg-secondary)); border-color: transparent; }
.contrib-day.level-4 { background: var(--accent); border-color: transparent; }

/* Footer */
.footer {
  text-align: center;
  padding: 32px 0;
  border-top: 1px solid var(--border);
  color: var(--text-secondary);
  font-size: 0.8rem;
}

.footer a {
  color: var(--accent);
  text-decoration: none;
}

.footer a:hover { text-decoration: underline; }

/* Responsive */
@media (max-width: 640px) {
  .repo-grid {
    grid-template-columns: 1fr;
  }
  .hero h1 { font-size: 1.5rem; }
  .stats-row { gap: 20px; }
  .stat-value { font-size: 1.3rem; }
}

/* Print */
@media print {
  .repo-card { break-inside: avoid; }
  body { background: #fff; color: #000; }
}
</style>
</head>
<body>

<div class="container">
  <section class="hero">
    <img class="avatar" src="${user.avatar_url}" alt="${displayName}" width="120" height="120" />
    <h1>${displayName}</h1>
    <p class="username"><a href="${user.html_url}" target="_blank" rel="noopener" style="color:inherit;text-decoration:none;">@${user.login}</a></p>
    ${user.bio ? `<p class="bio">${escapeHTML(user.bio)}</p>` : ""}
    <div class="info-row">
      ${locationHTML}
      ${companyHTML}
      ${blogHTML}
      ${twitterHTML}
    </div>
  </section>

  <div class="stats-row">
    <div class="stat-item">
      <div class="stat-value">${user.public_repos}</div>
      <div class="stat-label">Repositories</div>
    </div>
    <div class="stat-item">
      <div class="stat-value">${totalStars.toLocaleString()}</div>
      <div class="stat-label">Total Stars</div>
    </div>
    <div class="stat-item">
      <div class="stat-value">${totalForks.toLocaleString()}</div>
      <div class="stat-label">Total Forks</div>
    </div>
    <div class="stat-item">
      <div class="stat-value">${user.followers.toLocaleString()}</div>
      <div class="stat-label">Followers</div>
    </div>
    <div class="stat-item">
      <div class="stat-value">${memberSince}</div>
      <div class="stat-label">Member Since</div>
    </div>
  </div>

  <h2 class="section-title">Top Repositories</h2>
  <div class="repo-grid">
    ${repoCards}
  </div>

  ${sortedLangs.length > 0 ? `
  <h2 class="section-title">Languages</h2>
  <div class="lang-bar">${langBarSegments}</div>
  <div class="lang-legend">${langLegend}</div>
  ` : ""}

  <h2 class="section-title">Contribution Activity</h2>
  <div class="contrib-section">
    ${contributionGrid}
  </div>
</div>

<footer class="footer">
  <p>Generated by <a href="https://www.npmjs.com/package/devpitch">devpitch</a></p>
</footer>

</body>
</html>`;
}
// ─── Helpers ─────────────────────────────────────────────────────────────────
function escapeHTML(str) {
    return str
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}
function generateContributionGrid() {
    // Generate a simulated contribution grid (52 weeks x 7 days)
    // Seeded pseudo-random for consistent results per build
    let seed = 42;
    function rand() {
        seed = (seed * 16807 + 0) % 2147483647;
        return seed / 2147483647;
    }
    let html = '<div class="contrib-grid">';
    for (let w = 0; w < 52; w++) {
        html += '<div class="contrib-week">';
        for (let d = 0; d < 7; d++) {
            const r = rand();
            let level = 0;
            if (r > 0.45)
                level = 1;
            if (r > 0.65)
                level = 2;
            if (r > 0.82)
                level = 3;
            if (r > 0.93)
                level = 4;
            html += `<div class="contrib-day level-${level}"></div>`;
        }
        html += "</div>";
    }
    html += "</div>";
    return html;
}
// ─── CLI ─────────────────────────────────────────────────────────────────────
const program = new commander_1.Command();
program
    .name("devpitch")
    .description("Generate a professional developer portfolio/pitch page as a single HTML file")
    .version(VERSION)
    .requiredOption("--github <username>", "GitHub username to generate portfolio for")
    .option("--theme <theme>", "Theme: minimal, dark, colorful", "minimal")
    .option("-o, --output <file>", "Output file path (default: <username>-portfolio.html)")
    .action(async (opts) => {
    const username = opts.github;
    const theme = opts.theme;
    const validThemes = ["minimal", "dark", "colorful"];
    if (!validThemes.includes(theme)) {
        console.error(`Error: Invalid theme "${theme}". Choose from: ${validThemes.join(", ")}`);
        process.exit(1);
    }
    const outputFile = opts.output || `${username}-portfolio.html`;
    console.log(`\n  devpitch v${VERSION}`);
    console.log(`  ─────────────────────────────────`);
    try {
        const data = await fetchGitHubData(username);
        console.log(`  Generating HTML (${theme} theme)...`);
        const html = generateHTML(data, theme);
        const outPath = path.resolve(outputFile);
        fs.writeFileSync(outPath, html, "utf-8");
        const sizeKB = (Buffer.byteLength(html) / 1024).toFixed(1);
        console.log(`\n  Portfolio generated successfully!`);
        console.log(`  File: ${outPath}`);
        console.log(`  Size: ${sizeKB} KB`);
        console.log(`  Theme: ${theme}`);
        console.log(`  Repos: ${data.repos.length} (showing top ${Math.min(8, data.repos.length)})`);
        console.log(`  Languages: ${Object.keys(data.languages).length}`);
        console.log();
    }
    catch (err) {
        console.error(`\n  Error: ${err.message}`);
        process.exit(1);
    }
});
program.parse();
//# sourceMappingURL=index.js.map