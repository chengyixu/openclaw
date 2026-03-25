# semver-bump-cli

Bump npm package versions with git tags and conventional commit messages. Zero dependencies.

## Install

```bash
npm install -g @chengyixu/semver-bump-cli
# or use directly
npx @chengyixu/semver-bump-cli patch
```

## Usage

```bash
# Bump patch version (1.0.0 → 1.0.1)
semver-bump-cli patch

# Bump minor version (1.0.0 → 1.1.0)
semver-bump-cli minor

# Bump major version (1.0.0 → 2.0.0)
semver-bump-cli major

# Auto-detect bump type from conventional commits
semver-bump-cli auto

# Bump and create git tag
semver-bump-cli patch --tag

# Bump, tag, and push
semver-bump-cli patch --tag --push

# Dry run (show what would change)
semver-bump-cli minor --dry-run
```

## Features
- Supports patch, minor, major, and pre-release bumps
- Auto-detects version bump from conventional commits (feat/fix/BREAKING)
- Creates and pushes git tags
- Updates `package.json` and `package-lock.json`
- Dry-run mode
- Zero external dependencies
