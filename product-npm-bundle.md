# 35+ npm CLI Tools Bundle

**Everything you need to supercharge your developer workflow from the terminal.**

---

## What's Included

This bundle documents and organizes 35+ battle-tested npm CLI tools built and published by a prolific open-source developer. Each tool is production-ready, published on npm, and designed to solve real developer pain points.

---

## Tool Categories

### Git & Version Control
- **gitpulse** — Monitor git repo activity, commits, and contributor stats
- **gitclean** — Clean stale branches locally and remotely
- **gitstash** — Smarter git stash management with search and labels
- **gitbranch** — Branch lifecycle manager with auto-archiving
- **gitsync-cli** — Keep forks and clones in sync automatically
- **gitlog-viz** — Visualize git history as ASCII charts
- **gitpr** — PR workflow helper for GitHub CLI

### Code Quality & Analysis
- **depcheck-ai** — AI-powered dependency analysis and cleanup suggestions
- **codesize** — Track and report code size changes per commit
- **codestats** — Generate codebase statistics (lines, complexity, languages)
- **tscheck** — TypeScript diagnostics runner with readable output
- **npmaudit** — npm audit with fix suggestions and severity filtering
- **npmdeps** — Visualize and audit package dependencies
- **license-checker** — Scan all dependencies for license compliance

### Developer Productivity
- **devpitch** — Auto-generate GitHub issue proposals and bounty pitches
- **devstats** — Track personal coding stats across repos
- **devenv** — Environment setup checker for new machines
- **projinit** — Opinionated project scaffolder (TS, ESM, tests, CI)
- **npminit** — Smarter `npm init` with templates and conventions
- **tsconfig-init** — Generate battle-tested tsconfig.json files

### File & Data Tools
- **websnap-reader** — Capture web page snapshots as markdown
- **json-diff** — Semantic JSON diffing with colored output
- **csvutil** — CSV parsing, filtering, and transformation CLI
- **hashfile** — File integrity checker with SHA-256/MD5
- **mdlinks-checker** — Find and validate all links in markdown files
- **mdlint** — Markdown linting with customizable rules

### API & Network
- **httpc** — HTTP client CLI with saved request profiles
- **httpstat** — HTTP response timing and diagnostics
- **http-trace** — Full HTTP request/response tracing
- **mockapi** — Spin up mock REST APIs from JSON schema
- **portscout** — Port scanner and service identifier
- **urlmeta** — Fetch metadata, OG tags, and status for any URL

### Monitoring & Ops
- **perfwatch** — Monitor process CPU/memory in real time
- **procmon** — Process monitor with alerts and logging
- **logparse** — Parse and filter log files with pattern matching
- **logstream** — Stream and filter logs from multiple sources
- **envguard** — Validate environment variables against schema
- **envcheck** — Check .env files for missing/invalid values

---

## How to Use Each Tool

### Installation Pattern
```bash
npm install -g <tool-name>
# or use without installing:
npx <tool-name> [options]
```

### Quick Start Examples

```bash
# Check your git repo health
npx gitpulse --repo . --last 30d

# Generate a project README
npx readme-gen --dir . --output README.md

# Audit dependencies with AI suggestions
npx depcheck-ai --fix-suggestions

# Scan for license issues
npx license-checker --allow MIT,Apache-2.0

# Monitor a process
npx perfwatch --pid $(pgrep node) --interval 1s

# Capture a webpage as markdown
npx websnap-reader --url https://example.com --output snap.md
```

---

## Bundle Value

Each tool saves 30 minutes to 2 hours of manual work per use. At an average dev rate of $75/hour:

| Tool Category | Time Saved/Week | $ Value/Week |
|---------------|-----------------|--------------|
| Git tools (7) | 3 hours | $225 |
| Code quality (6) | 2 hours | $150 |
| Productivity (6) | 4 hours | $300 |
| File/data (6) | 1 hour | $75 |
| API/network (6) | 2 hours | $150 |
| Monitoring (6) | 1 hour | $75 |
| **Total** | **13 hours** | **$975/week** |

---

## Source & Updates

All tools are open source on GitHub (github.com/chengyixu). This bundle includes:

- Full documentation for every tool
- Usage examples and real-world recipes
- Cheatsheet PDF (all commands on one page)
- 6 months of free updates as new tools are added

---

## Author

Built by Wilson Xu — open-source developer, technical writer, and CLI tools enthusiast. Published 35+ tools on npm with combined thousands of downloads.

---

*Version 1.0 — March 2026*
