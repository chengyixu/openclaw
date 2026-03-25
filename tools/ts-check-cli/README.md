# ts-check-cli (tsc-reporter)

TypeScript type checker CLI with beautiful error output and CI integration. Zero dependencies.

## Install

```bash
npm install -g ts-check-cli
# or use directly
npx ts-check-cli
```

## Usage

```bash
# Type-check current project
ts-check-cli

# Check a specific tsconfig
ts-check-cli --project tsconfig.prod.json

# Show errors grouped by file
ts-check-cli --group-by file

# Output as JSON (for CI tools)
ts-check-cli --json

# Fail on N or more errors
ts-check-cli --max-errors 0
```

## Features
- Colorized, readable TypeScript error output
- Groups errors by file or error code
- JSON output for integration with CI dashboards
- Configurable error threshold for CI gates
- Works with any `tsconfig.json`
- Zero external dependencies
