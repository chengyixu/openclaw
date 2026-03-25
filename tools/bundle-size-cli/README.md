# bundle-size-cli

Analyze JavaScript bundle sizes with gzip/brotli compression stats and size budgets. Zero dependencies.

## Install

```bash
npm install -g bundle-size-cli
# or use directly
npx bundle-size-cli dist/
```

## Usage

```bash
# Analyze a dist folder
bundle-size-cli dist/

# Check against size budget (fail CI if over limit)
bundle-size-cli dist/ --budget 200kb

# Show gzip and brotli sizes
bundle-size-cli dist/ --compress

# Output as JSON
bundle-size-cli dist/ --json

# Watch for changes
bundle-size-cli dist/ --watch
```

## Features
- Reports raw, gzip, and brotli sizes for each file
- Configurable per-file and total size budgets
- CI-friendly exit codes (non-zero on budget breach)
- Supports globs: `bundle-size-cli 'dist/**/*.js'`
- Zero external dependencies
