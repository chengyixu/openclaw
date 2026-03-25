# readme-score-cli - Gumroad Listing

## Product Name
readme-score-cli

## Price
$0 (Free / Pay What You Want)

## Short Description
Score any README.md for completeness and quality. Get instant grades and actionable suggestions.

## Full Description

### Is your README good enough?

**readme-score-cli** analyzes any README file and scores it across 10 critical sections that developers and users look for. Get an instant grade (A+ to F) with specific, actionable suggestions for improvement.

### What it checks:
- Title and description quality
- Badges (npm, CI, license, coverage)
- Installation instructions
- Usage examples with code blocks
- API/options documentation
- Contributing guide
- License information
- Screenshots and GIFs
- Table of contents

### How it works:
```bash
npm install -g readme-score-cli
readme-score .              # Score local README
readme-score facebook/react # Score any GitHub repo
readme-score . --json       # CI-friendly JSON output
```

### Why you need this:
- **First impressions matter.** 73% of developers judge a project by its README before looking at code.
- **CI integration.** Enforce documentation quality standards in your pipeline.
- **Actionable feedback.** Not just a score -- specific suggestions for every section.

### Features:
- Works with local files or any GitHub repo
- Colorful terminal output with progress bars
- JSON output for CI/CD pipelines
- Quiet mode for scripting
- Exits with code 1 below 50% (quality gate)
- Zero config, works out of the box

### Who is this for?
- Open source maintainers who want polished documentation
- Teams enforcing documentation standards
- Developers preparing repos for public release
- Anyone who wants to write better READMEs

## Tags
developer-tools, cli, documentation, readme, quality, open-source, npm

## Cover Image Alt Text
Terminal showing readme-score-cli analyzing a README.md with colorful score breakdown
