# gitpulse

[![npm version](https://img.shields.io/npm/v/@chengyixu/gitpulse.svg)](https://www.npmjs.com/package/@chengyixu/gitpulse)
[![npm downloads](https://img.shields.io/npm/dm/@chengyixu/gitpulse.svg)](https://www.npmjs.com/package/@chengyixu/gitpulse)
[![license](https://img.shields.io/npm/l/@chengyixu/gitpulse.svg)](https://github.com/chengyixu/gitpulse/blob/main/LICENSE)

> Instant health check for any GitHub repository. Answers the question: **"Should I depend on this repo?"**

One command gives you activity scores, bus factor analysis, response time estimates, and a clear verdict -- so you can make informed decisions before adding a dependency or contributing to a project.

## Demo

```
$ gitpulse facebook/react

  facebook/react -- Active & Healthy
  ========================================================
  Stars: 232,000  Forks: 47,200  Watchers: 6,700
  940 open issues
  A JavaScript library for building user interfaces

  ACTIVITY (last 30 days)                    Score: 82/100
  ----------------------------------------------------------
  Commits:      147 (38 in last 7d)      [################....]
  PRs opened:   52
  PRs merged:   41
  Issues opened: 28
  Issues closed: 19

  BUS FACTOR
  ----------------------------------------------------------
  Bus factor:   8 (1,842 total contributors)
  Top: @acdlite (18%), @gnoff (14%), @sebmarkbage (11%)

  HEALTH
  ----------------------------------------------------------
  First response:    ~4 hours (median)
  PR merge time:     ~18 hours (median)
  Issue close rate:  68%

  VERDICT: Active & Healthy
```

## Install

```bash
npm install -g @chengyixu/gitpulse
```

Or run without installing:

```bash
npx @chengyixu/gitpulse facebook/react
```

## Usage

### Full health report

```bash
gitpulse facebook/react
```

### Compact one-line summary

```bash
gitpulse vercel/next.js --compact
# => next.js  Active & Healthy  Score: 91/100  Bus: 12  Stars: 128k
```

### JSON output for scripting

```bash
gitpulse pallets/flask --json
```

### Works with full GitHub URLs

```bash
gitpulse https://github.com/denoland/deno
```

## Use Cases

**Evaluating a new dependency:**
```bash
# Before adding a package, check if the repo is maintained
gitpulse expressjs/express
gitpulse fastify/fastify
# Compare verdicts and pick the healthier project
```

**Auditing your stack:**
```bash
# Check health of repos you depend on
for repo in facebook/react vercel/next.js prisma/prisma; do
  gitpulse $repo --compact
done
```

**CI/CD health gates:**
```bash
# Use JSON output in scripts
SCORE=$(gitpulse some/repo --json | jq '.activity.activityScore')
if [ "$SCORE" -lt 20 ]; then
  echo "WARNING: dependency repo has low activity"
fi
```

## What it measures

| Metric | Description |
|--------|-------------|
| **Activity Score** (0-100) | Weighted score of commits, PRs, and issues in the last 30 days |
| **Bus Factor** | How many contributors produce 80% of commits |
| **First Response Time** | Median time to first comment on issues |
| **PR Merge Time** | Median time from PR open to merge |
| **Issue Close Rate** | Percentage of issues that get closed |
| **Verdict** | One-line assessment: Active & Healthy, Declining, Abandoned, etc. |

### Verdict Levels

| Verdict | Meaning |
|---------|---------|
| Active & Healthy | High activity, multiple contributors, responsive |
| Active but Understaffed | Lots of activity, low bus factor |
| Slowing Down | Decreasing activity trend |
| Minimal Maintenance | Some activity, mostly patches |
| Declining | Significant drop in activity |
| Abandoned | No meaningful activity in 30+ days |
| Archived | Repository is archived on GitHub |

## Why gitpulse over alternatives?

| Feature | gitpulse | GitHub Insights | OSSF Scorecard | Snyk Advisor |
|---------|:--------:|:---------------:|:--------------:|:------------:|
| CLI-first | Yes | No (web only) | Yes | No |
| Bus factor analysis | Yes | No | No | No |
| Activity scoring | Yes | Partial | Partial | Yes |
| Response time estimates | Yes | No | No | Partial |
| One-command verdict | Yes | No | No | No |
| JSON output | Yes | No | Yes | No |
| Works without auth | Yes | Requires login | Yes | Yes |
| Zero config | Yes | N/A | Needs setup | N/A |

## Authentication

By default, GitHub allows 60 API requests/hour for unauthenticated users. For higher limits (5,000/hr), set a token:

```bash
export GITHUB_TOKEN=ghp_your_token_here
# or
export GH_TOKEN=ghp_your_token_here
```

No special scopes are needed -- a basic token with no permissions works fine.

## License

MIT
