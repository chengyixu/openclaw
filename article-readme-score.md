---
title: "I Built a CLI That Scores Your README — Here's What I Learned About Documentation"
published: true
description: "readme-score-cli analyzes any README.md across 10 key sections and gives you an instant grade with actionable suggestions. Here's how it works and what makes a great README."
tags: opensource, documentation, cli, productivity
canonical_url:
cover_image:
---

# I Built a CLI That Scores Your README -- Here's What I Learned About Documentation

Your README is your project's front door. A developer lands on your repo, scans the README for 30 seconds, and decides: star or bounce.

I built **[readme-score-cli](https://www.npmjs.com/package/readme-score-cli)** to answer a simple question: *Is my README good enough?*

## The Problem

Every open source maintainer knows they should write a good README. But "good" is vague. Does it need badges? A table of contents? Screenshots? How much detail in the installation section?

I analyzed hundreds of popular repos and distilled what makes a README actually useful into 10 concrete, scorable sections.

## What readme-score-cli Checks

The tool scores your README across 10 sections, each worth up to 10 points (100 total):

| Section | What it Looks For |
|---------|------------------|
| **Title** | Clear H1 heading, proper length, subtitle/description |
| **Description** | Word count, clarity, bold highlights |
| **Badges** | npm version, CI status, license, coverage, downloads |
| **Installation** | Code blocks, package manager commands |
| **Usage Examples** | Multiple code examples, explanations |
| **API Documentation** | Parameter tables, code samples |
| **Contributing Guide** | PR workflow, setup commands, code of conduct |
| **License** | Specific license type, linked LICENSE file |
| **Screenshots/GIFs** | Visual demos, animated walkthroughs |
| **Table of Contents** | Navigation links for longer docs |

## Quick Start

```bash
npm install -g readme-score-cli

# Score your local README
readme-score .

# Score any GitHub repo
readme-score facebook/react

# JSON output for CI pipelines
readme-score . --json
```

## What I Found Scoring Popular Repos

I ran the tool against some well-known projects. The results were interesting:

- **Very large projects** often score lower than you'd expect -- they rely on separate documentation sites and keep READMEs minimal.
- **Mid-size projects** with active communities tend to score highest -- they put effort into onboarding.
- **Screenshots and GIFs** are the most commonly missing section. Adding a single demo GIF can dramatically improve a README's effectiveness.
- **Tables of contents** are almost always missing in READMEs under 500 words, but become essential above that.

## The Most Impactful Improvements

Based on the scoring patterns, here are the highest-ROI improvements you can make:

### 1. Add a one-liner below your title

Don't make people guess what your project does. Right below the `# Title`, add a bold one-sentence description:

```markdown
# my-tool

**A fast, zero-config CLI for converting CSV files to JSON with type inference.**
```

### 2. Include at least one code example

The single biggest factor in README quality. Show, don't tell:

```markdown
## Usage

```bash
my-tool convert data.csv --output result.json
```
```

### 3. Add badges

They take 2 minutes and instantly signal project health:

```markdown
[![npm](https://img.shields.io/npm/v/my-tool)](https://npmjs.com/package/my-tool)
[![CI](https://github.com/user/my-tool/actions/workflows/ci.yml/badge.svg)](...)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](...)
```

### 4. Add a demo GIF

Nothing converts "browsing" to "installing" like seeing the tool in action. Tools like [VHS](https://github.com/charmbracelet/vhs) or [asciinema](https://asciinema.org) make this easy.

## Using it in CI

One of my favorite features: readme-score exits with code 1 if the score drops below 50%. Use it as a documentation quality gate:

```yaml
# .github/workflows/docs.yml
name: README Quality
on: [push, pull_request]
jobs:
  check-readme:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx readme-score-cli . --quiet
```

Now your CI fails if someone strips the README during a refactor.

## Technical Details

The tool is built with TypeScript and uses pure string analysis (no AI, no API calls). It parses markdown headings to extract sections, then applies heuristics for each scoring category:

- **Section detection** uses regex matching on heading text to find Installation, Usage, Contributing, etc.
- **Quality scoring** checks for code blocks, word count, markdown formatting, badge patterns, and image references.
- **GitHub fetching** tries `main`, `master`, and `HEAD` branches automatically.

The entire tool is ~400 lines of TypeScript with just 4 dependencies (chalk, commander, cli-progress, marked).

## What's Next

I'm planning to add:
- A `--fix` mode that generates missing sections with templates
- Support for README files in other languages
- A GitHub Action for easier CI integration
- Comparison mode: score your README against the top repos in your category

## Try It

```bash
npx readme-score-cli .
```

Run it on your own projects and see where you stand. I'd love to hear what score you get -- drop a comment below.

**GitHub:** [readme-score-cli](https://github.com/chengyixu/readme-score-cli)
**npm:** [readme-score-cli](https://www.npmjs.com/package/readme-score-cli)

---

*What's the most important section of a README in your opinion? I'd argue it's the first code example -- but I'd love to hear different perspectives.*
