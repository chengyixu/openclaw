# changelog-gen-cli — Gumroad Listing

## Product Name
changelog-gen — Automatic Changelog Generator

## Tagline
Generate beautiful, structured changelogs from your git history in seconds.

## Price
$0+ (Pay what you want)

## Description

**changelog-gen** is a zero-dependency CLI tool that automatically generates polished changelogs from your git commit history using the Conventional Commits standard.

### Why changelog-gen?

- **Zero config** — Just run `changelog-gen` in any git repo. It auto-detects your latest tag and generates the changelog instantly.
- **Beautiful output** — Emoji-categorized sections, breaking change warnings, commit stats, and author attribution.
- **3 output formats** — Markdown (perfect for GitHub releases), JSON (for automation), and colorful terminal output.
- **Conventional Commits** — Automatically parses `feat:`, `fix:`, `chore:`, `docs:`, `refactor:`, `perf:`, `test:`, `ci:`, `build:`, `revert:` prefixes.
- **Version ranges** — Generate changelogs between any two tags: `changelog-gen v1.0.0..v2.0.0`
- **CHANGELOG.md writer** — Use `--write` to automatically create or prepend to your CHANGELOG.md file.
- **Zero dependencies** — Pure TypeScript, compiles to standalone Node.js. No bloated node_modules.

### Features

- Parse conventional commits (feat:, fix:, chore:, docs:, refactor:, perf:, test:, ci:, build:, revert:)
- Group changes by type with emoji headers
- Support version ranges: `changelog-gen v1.0.0..v2.0.0`
- Auto-detect latest tag: `changelog-gen` (from last tag to HEAD)
- Output formats: markdown (default), JSON, plain text with colors
- Include commit hashes, authors, dates
- Detect breaking changes (! suffix or BREAKING CHANGE in body)
- `--unreleased` flag for changes since last tag
- `--write` flag to write/prepend to CHANGELOG.md
- Colorful terminal output with per-type color coding

### Installation

```bash
npm install -g changelog-gen-cli
```

### Usage

```bash
# Auto-detect last tag, show changes to HEAD
changelog-gen

# Specific version range
changelog-gen v1.0.0..v2.0.0

# Markdown output
changelog-gen --format markdown

# JSON output (great for CI/CD pipelines)
changelog-gen --format json

# Write to CHANGELOG.md
changelog-gen --format markdown --write

# Unreleased changes only
changelog-gen --unreleased
```

### Example Output

```
============================================================
  Changelog: v1.0.0..HEAD
  2026-03-20
============================================================

  ⚠  BREAKING CHANGES
  ----------------------------------------
  ● redesign authentication module (46995b9)

  5 commits by 2 contributors

  ✨  FEATURES
  ----------------------------------------
  ● [dashboard] add analytics widget
    386a620 • John Doe • 2026-03-20

  🐛  BUG FIXES
  ----------------------------------------
  ● correct timezone handling
    3312f7a • Jane Smith • 2026-03-19

  ⚡  PERFORMANCE
  ----------------------------------------
  ● optimize database queries
    94b4e67 • John Doe • 2026-03-18

============================================================
```

### Who is this for?

- **Open source maintainers** who need professional changelogs for releases
- **Dev teams** who use conventional commits and want automated release notes
- **CI/CD pipelines** that need structured changelog data (JSON output)
- **Anyone** tired of manually writing changelogs

### Tech Stack

- TypeScript
- Zero runtime dependencies
- Node.js 16+
- Works on macOS, Linux, Windows

## URL
https://chengyi3.gumroad.com/l/changelog-gen

## Thumbnail Description
Terminal screenshot showing colorful changelog output with emoji-categorized sections for Features, Bug Fixes, Performance, and Breaking Changes.

## Tags
changelog, git, conventional-commits, devtools, cli, release-notes, automation, developer-tools, npm
