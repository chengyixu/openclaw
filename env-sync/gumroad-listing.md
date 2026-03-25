# env-sync — Gumroad Listing

## Product Name
env-sync: .env File Sync & Validation CLI

## Price
$0+ (Pay what you want / Free tier)

## Description

**Stop losing time to misconfigured environment variables.**

env-sync is a developer CLI tool that keeps your `.env` files consistent, secure, and in sync across all your projects and environments.

### The Problem
- Deployed to production and forgot to set `STRIPE_SECRET_KEY`? Crash.
- Frontend and backend have different `API_URL` values? Silent bugs.
- Accidentally committed `.env` with real credentials to git? Security breach.
- New developer joins and has no idea what env vars are needed? Onboarding nightmare.

### The Solution

env-sync gives you 6 powerful commands:

**`env-sync diff .env .env.production`** — See exactly what's missing, extra, or changed between any two env files. Color-coded diff output shows you problems at a glance.

**`env-sync check`** — Validate your `.env` against `.env.example`. Instantly find missing required variables before your app crashes in production.

**`env-sync sync ./frontend ./backend`** — Compare shared variables across multiple services. Find conflicts where the same key has different values.

**`env-sync example .env`** — Auto-generate `.env.example` from your real `.env` file. Strips all values, keeps keys and comments.

**`env-sync secrets .env`** — Scan for exposed secrets: API keys, tokens, passwords, connection strings. Detects 30+ secret patterns including Stripe, AWS, GitHub, JWT, and database credentials.

**`env-sync list`** — List all `.env` files in a directory with variable counts.

### Features
- Colorful terminal output with clear diff markers
- `--json` flag for programmatic use and CI/CD pipelines
- Exit code 1 on failures (perfect for CI gates)
- Supports `.env`, `.env.local`, `.env.production`, `.env.development`, etc.
- Zero dependencies — just Node.js 16+
- Written in TypeScript, fully typed

### Install

```bash
npm install -g @chengyixu/env-sync
```

### Use in CI/CD

```yaml
# GitHub Actions
- run: npx @chengyixu/env-sync check --json
- run: npx @chengyixu/env-sync diff .env .env.production --json
```

### Who Is This For?
- Full-stack developers managing multiple services
- DevOps engineers enforcing env var consistency
- Team leads onboarding new developers
- Anyone who's been burned by a missing env var in production

## Tags
developer-tools, cli, devops, environment-variables, dotenv, security, nodejs

## Thumbnail Text
env-sync — Never deploy with missing env vars again.

## URL
https://chengyi3.gumroad.com/l/env-sync
