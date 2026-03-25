# devpitch

Generate a professional developer portfolio/pitch page as a single HTML file from your GitHub profile.

## Install

```bash
npm install -g devpitch
```

## Usage

```bash
# Generate portfolio from GitHub profile
devpitch --github <username>

# Use dark theme
devpitch --github <username> --theme dark

# Save to specific file
devpitch --github <username> -o portfolio.html
```

## Themes

- `minimal` (default) — Clean, light professional look
- `dark` — GitHub-dark inspired theme
- `colorful` — Vibrant purple/pink gradient theme

## Features

- Fetches GitHub profile, repos, languages via GitHub API
- Generates a single-file responsive HTML (no external dependencies)
- Multiple themes: minimal, dark, colorful
- Includes: bio, top repos with stars, language breakdown, contribution graph
- Zero runtime dependencies except commander

## Output

A single self-contained HTML file with:
- Profile header with avatar, bio, and links
- Key stats (repos, stars, forks, followers)
- Top 8 repositories with descriptions, languages, and topics
- Language breakdown with color-coded bar
- Contribution activity heatmap
- Fully responsive design

## License

MIT
