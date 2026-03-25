# git-standup-cli

Generate daily standup reports from your git commit history. Zero dependencies.

## Install

```bash
npm install -g git-standup-cli
# or use directly
npx git-standup-cli
```

## Usage

```bash
# Show commits from today
git-standup-cli

# Show commits from the last 3 days
git-standup-cli --days 3

# Filter by author email
git-standup-cli --author you@example.com

# Scan all git repos in current directory (monorepo)
git-standup-cli --all

# Output as JSON
git-standup-cli --json
```

## Features
- Scans current repo or all subdirectories
- Filters by author, date range, or branch
- Generates copy-paste-ready standup text
- Supports monorepo workspaces
- Zero external dependencies
