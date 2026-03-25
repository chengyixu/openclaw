# Gumroad Listing: ghstats-cli

## Product Name
ghstats-cli -- GitHub Profile & Repository Analyzer

## Price
$0 (free, pay-what-you-want with $0 minimum)

## Short Description
A command-line tool that generates beautiful dashboards of any GitHub user's profile stats, top repositories, language breakdown, and recent activity. Compare multiple developers side by side. Perfect for portfolio building, recruiting, and team assessments.

## Full Description

### What is ghstats-cli?

ghstats-cli is a developer CLI tool that pulls stats from the GitHub API and renders them as a clean, colorful terminal dashboard. No signup, no browser -- just run a command and get instant insights.

### What You Get

- **User Profile Analysis** -- see repos, stars, forks, followers, and join date at a glance
- **Top Repositories** -- ranked by stars with language, forks, and last update
- **Language Breakdown** -- visual bar chart showing the distribution of programming languages
- **Recent Activity** -- summary of pushes, PRs, issues, and more from the last 90 days
- **Repo Inspector** -- deep dive into any repository's stats
- **Profile Comparison** -- compare 2+ developers in a side-by-side table
- **JSON Export** -- pipe output to other tools with `--json`

### Who Is This For?

- **Developers** building their portfolio or preparing for interviews
- **Recruiters** evaluating GitHub profiles of engineering candidates
- **Team Leads** assessing open source contributions
- **DevRel** professionals researching community contributors

### Installation

```bash
npm install -g ghstats-cli
```

Then just run:

```bash
ghstats torvalds
ghstats facebook/react
ghstats compare dev1 dev2
```

### Technical Details

- Built with TypeScript, Commander, Chalk, and cli-table3
- Uses GitHub REST API v3 (works without authentication, higher limits with token)
- Rate limit aware -- warns before you hit limits
- Supports Node.js 18+

## Tags
developer-tools, github, cli, analytics, open-source, node, npm

## Cover Image Suggestion
Terminal screenshot showing the colored dashboard output for a popular GitHub user (e.g., the profile breakdown with language bar chart).

## Thumbnail Text
GitHub Stats in Your Terminal

## URL Slug
ghstats-cli
