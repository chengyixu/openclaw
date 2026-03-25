# repo-health-cli

> Check the health of any GitHub repository — stars, activity, issues, license, community files, and more.

[![npm version](https://img.shields.io/npm/v/repo-health-cli.svg)](https://www.npmjs.com/package/repo-health-cli)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

## Install

```bash
npm install -g repo-health-cli
```

## Usage

```bash
# Full health report
repo-health facebook/react

# Check only recent activity
repo-health facebook/react --check activity

# Check only issue stats
repo-health facebook/react --check issues

# JSON output (great for CI pipelines)
repo-health facebook/react --json

# Compare two repositories side-by-side
repo-health --compare facebook/react,vuejs/vue
```

## Sample Output

```
  repo-health-cli — Health Report
  ══════════════════════════════════════════════
  facebook/react
  The library for web and native user interfaces

  Overall Score: 92/100  ● Healthy

  Activity
  ────────────────────────────────────────────
  ✔  Last push             2d ago
  ✔  Created               4018d ago
  ✔  Default branch        main

  Popularity
  ────────────────────────────────────────────
  ✔  Stars                 226,000
  ✔  Forks                 46,000
  ✔  Watchers              6,700
  ✔  Language              JavaScript

  Issues & PRs
  ────────────────────────────────────────────
  ✔  Open issues/PRs       742  (moderate)

  Releases
  ────────────────────────────────────────────
  ✔  Latest release        v18.3.1  (200d ago)
  ✔  Recent releases       5

  License
  ────────────────────────────────────────────
  ✔  License               MIT

  Community Files
  ────────────────────────────────────────────
  ✔  README                Present
  ✔  CONTRIBUTING          Present
  ⚠  CODE_OF_CONDUCT       Missing
```

## Health Metrics

| Metric | Green | Yellow | Red |
|---|---|---|---|
| Last push | ≤ 30 days | ≤ 180 days | > 180 days |
| Stars | ≥ 1,000 | ≥ 100 | < 100 |
| Open issues | < 50 | < 300 | ≥ 300 |
| Releases | ≤ 90 days | ≤ 365 days | > 365 days |
| License | Present | — | Missing |

## Exit Codes (useful for CI)

| Code | Meaning |
|---|---|
| 0 | Healthy (score ≥ 75) |
| 1 | Fair (score ≥ 45) |
| 2 | Needs attention (score < 45) |

## Environment Variables

- `GITHUB_TOKEN` — Increase rate limit from 60/hr (unauthenticated) to 5,000/hr

```bash
GITHUB_TOKEN=ghp_xxx repo-health torvalds/linux
```

## No External Dependencies

Built with Node.js built-ins only (`https`, `process`). Nothing to install beyond the CLI itself.

## License

MIT
