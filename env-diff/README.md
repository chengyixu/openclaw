# env-diff-cli

> Compare `.env` files across environments to find missing or mismatched variables — instantly.

Never deploy to production with missing environment variables again.

## Install

```bash
npm install -g env-diff-cli
```

Or run without installing:

```bash
npx env-diff-cli .env .env.production
```

## Usage

```
env-diff <file1> <file2> [options]
```

### Arguments

| Argument | Description |
|----------|-------------|
| `file1`  | Base environment file (e.g. `.env`) |
| `file2`  | Target environment file (e.g. `.env.production`) |

### Options

| Flag | Description |
|------|-------------|
| `--keys-only` | Show only key names, hide values (safe for CI logs) |
| `--no-color`  | Disable color output |
| `-h, --help`  | Show help |

## Examples

### Basic comparison

```bash
env-diff .env .env.production
```

```
env-diff  .env vs .env.production
  8 total keys  |  4 identical  |  2 mismatched  |  2 missing

──────────────────────────────────────────────────────────────────────────────
 Only in .env  (1 key missing from .env.production)
──────────────────────────────────────────────────────────────────────────────
  - DEBUG  =  true

──────────────────────────────────────────────────────────────────────────────
 Only in .env.production  (1 key missing from .env)
──────────────────────────────────────────────────────────────────────────────
  + SENTRY_DSN  =  https://abc123@sentry.io/456

──────────────────────────────────────────────────────────────────────────────
 Mismatched values  (2 keys)
──────────────────────────────────────────────────────────────────────────────
  ~ DATABASE_URL
      .env:             postgres://localhost/myapp_dev
      .env.production:  postgres://prod-host/myapp_prod
  ~ NODE_ENV
      .env:             development
      .env.production:  production
```

### Hide values (safe for CI/CD pipelines)

```bash
env-diff .env .env.staging --keys-only
```

### Disable color (for plain text output)

```bash
NO_COLOR=1 env-diff .env .env.production
# or
env-diff .env .env.production --no-color
```

### Use in CI/CD

```yaml
# GitHub Actions
- name: Check env consistency
  run: |
    npx env-diff-cli .env.example .env.production --keys-only
    # Exits with code 1 if differences found, 0 if identical
```

```bash
# Pre-deploy hook
env-diff .env.example .env.production --keys-only && echo "OK" || exit 1
```

## Exit Codes

| Code | Meaning |
|------|---------|
| `0`  | Files are identical (same keys and values) |
| `1`  | Differences found (missing or mismatched keys) |
| `2`  | Error (file not found, wrong arguments) |

This makes `env-diff` scriptable — use it in CI pipelines to block deploys when required variables are missing.

## Features

- Zero dependencies — uses only Node.js built-ins
- Supports quoted values (`KEY="value"`, `KEY='value'`)
- Skips comments and blank lines
- Truncates long values for readability
- Respects `NO_COLOR` environment variable
- Works with any plain-text key=value file

## Why env-diff-cli?

Production outages from missing env vars are embarrassingly common. `env-diff-cli` gives you a fast, scriptable way to:

- Verify `.env.example` matches your actual `.env` before commits
- Audit staging vs production config before deploys
- Onboard new developers by comparing their local `.env` to the team template
- Catch accidental secret leaks (a key present in dev but not prod could be a placeholder)

## License

MIT
