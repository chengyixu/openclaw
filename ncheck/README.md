# ncheck-cli

Check Node.js project health in one command.

## Install

```bash
npm install -g ncheck-cli
```

## Usage

```bash
# Check current project
ncheck

# Check specific project
ncheck ./my-app

# JSON output
ncheck --json

# CI mode (exit 1 if score < C)
ncheck --ci

# Verbose output
ncheck --verbose
```

## Checks

- **package.json quality** — name, version, description, keywords, repository
- **Essential scripts** — test, build, lint
- **Recommended scripts** — start, dev, format, typecheck, clean
- **Node.js version** — .nvmrc / .node-version / engines.node compatibility
- **Lock file** — package-lock.json / yarn.lock / pnpm-lock.yaml presence
- **Outdated dependencies** — via `npm outdated`
- **Security vulnerabilities** — via `npm audit`
- **TypeScript** — tsconfig.json validity and strictness
- **License** — SPDX identifier and LICENSE file
- **Git** — .git repo and .gitignore with node_modules
- **CI/CD** — GitHub Actions, Travis, CircleCI, GitLab CI, etc.

## Health Grades

| Grade | Score   | Meaning   |
|-------|---------|-----------|
| A     | 90-100  | Excellent |
| B     | 80-89   | Good      |
| C     | 70-79   | Fair      |
| D     | 60-69   | Poor      |
| F     | 0-59    | Critical  |

## CI Integration

```yaml
# .github/workflows/health.yml
name: Health Check
on: [push, pull_request]
jobs:
  health:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
      - run: npm ci
      - run: npx ncheck-cli --ci
```

## License

MIT
