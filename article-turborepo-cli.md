# Managing Multiple CLI Tools with Turborepo

When you maintain a handful of CLI tools, a simple shell script gets the job done. When that number crosses fifty, everything breaks. Builds take forever. Tests run sequentially. Publishing one package means waiting for the entire suite to rebuild. We hit that wall at 59 CLI tools and switched to Turborepo. Here is everything we learned.

## Why Turborepo for CLI Monorepos

Most Turborepo content focuses on web apps — Next.js frontends sharing component libraries. But the real superpower of Turborepo shows up when you manage dozens of independent CLI packages that share common infrastructure.

Before Turborepo, our monorepo of 59 Node.js CLI tools used a homegrown bash script that ran `npm run build` in each package directory sequentially. A full build took over 40 minutes. Tests added another 25. Publishing was a manual nightmare of checking which packages had changed, bumping versions, and hoping nothing broke.

Turborepo solves three specific problems for CLI monorepos:

1. **Parallel execution** — It understands your dependency graph and runs tasks in parallel wherever possible, saturating all CPU cores.
2. **Content-aware caching** — If a package's source files haven't changed, Turborepo skips the build entirely and replays the cached output.
3. **Pipeline orchestration** — You declare that tests depend on builds, that linting runs independently, and Turborepo figures out the optimal execution order.

There are alternatives. Nx is powerful but heavier and more opinionated. Lerna is effectively in maintenance mode. Rush works well for large enterprises but carries significant configuration overhead. Turborepo hits a sweet spot: minimal config, fast results, and it stays out of your way.

## Setting Up turbo.json for CLI Projects

The setup is straightforward. Install Turborepo at the root of your monorepo:

```bash
npm install turbo --save-dev
```

Your monorepo structure should use npm/yarn/pnpm workspaces. Each CLI tool lives in its own directory under `packages/`:

```
monorepo/
  packages/
    websnap-reader/
    ghbounty/
    devpitch/
    pricemon/
    repo-readme-gen/
    ... (54 more)
  turbo.json
  package.json
```

The root `package.json` declares the workspace:

```json
{
  "name": "cli-tools",
  "private": true,
  "workspaces": ["packages/*"]
}
```

Now the key file — `turbo.json`. For CLI tools, the configuration differs from typical web app setups because CLI packages rarely depend on each other. Most are independent entry points that might share a few utility libraries:

```json
{
  "$schema": "https://turbo.build/schema.json",
  "globalDependencies": ["tsconfig.base.json"],
  "pipeline": {
    "build": {
      "dependsOn": ["^build"],
      "outputs": ["dist/**"],
      "cache": true
    },
    "test": {
      "dependsOn": ["build"],
      "outputs": [],
      "cache": true
    },
    "lint": {
      "outputs": [],
      "cache": true
    },
    "typecheck": {
      "dependsOn": ["^build"],
      "outputs": [],
      "cache": true
    }
  }
}
```

A few things to note. The `"dependsOn": ["^build"]` in the build task means "build my dependencies first." The caret (`^`) indicates upstream dependencies. For most CLI tools that don't depend on sibling packages, this resolves immediately and they all build in parallel. The `"dependsOn": ["build"]` in the test task (no caret) means "run my own build before my tests." This ensures compiled output exists before tests execute.

## Parallel Builds Across 50+ Packages

Run `turbo run build` and watch the magic. Turborepo analyzes the dependency graph across all 59 packages and schedules builds to maximize parallelism. On an 8-core machine, you will typically see 8 builds running simultaneously.

You can control concurrency explicitly:

```bash
turbo run build --concurrency=16
```

Or use a percentage of available cores:

```bash
turbo run build --concurrency=75%
```

For our 59 CLI tools, most of which are independent TypeScript packages compiled with `tsup` or `esbuild`, the first full build takes about 3 minutes on an M2 MacBook Pro. Compare that to 40+ minutes with sequential builds. That is not a typo — the combination of parallelism and fast bundlers turns a coffee-break build into something you barely notice.

The dependency graph matters here. If you have shared utility packages (we have three: `@cli-tools/core`, `@cli-tools/config`, and `@cli-tools/testing`), Turborepo builds those first, then fans out to all dependent packages simultaneously. The topology-aware scheduling means you never waste time building something before its dependencies are ready.

## Caching: Skip Rebuilding Unchanged Tools

This is where the real time savings come from. After the initial build, subsequent runs skip packages that haven't changed. Turborepo hashes each package's source files, dependencies, and environment variables. If the hash matches a previous run, it replays the cached output instantly.

```
$ turbo run build
• Packages in scope: 59
• Running build in 59 packages
• Remote caching disabled
  ... (cache hits)
 websnap-reader:build  cache hit, replaying output
 ghbounty:build        cache hit, replaying output
 devpitch:build        cache hit, replaying output
 pricemon:build        RUNNING
 repo-readme-gen:build cache hit, replaying output

 Tasks:    58 successful, 1 running
 Cached:   58 cached, 1 total
 Time:     4.2s
```

When you change one tool out of 59, only that tool rebuilds. The other 58 replay from cache in milliseconds. In day-to-day development, builds take under 5 seconds instead of minutes.

You can inspect what Turborepo considers as inputs for cache keys:

```bash
turbo run build --dry=json
```

This outputs the full hash inputs for every task, which is invaluable for debugging cache misses. Common causes of unexpected cache misses include:

- Environment variables changing between runs (use `globalEnv` and `env` in turbo.json to control which variables affect the hash)
- Timestamp-based operations in build scripts
- Non-deterministic code generation

To pin environment variables that should affect caching:

```json
{
  "pipeline": {
    "build": {
      "dependsOn": ["^build"],
      "outputs": ["dist/**"],
      "env": ["NODE_ENV"],
      "cache": true
    }
  }
}
```

## Pipeline Dependencies: Test After Build

The pipeline configuration in `turbo.json` is a directed acyclic graph (DAG) of tasks. For CLI tools, the typical dependency chain is:

```
lint (independent) ──┐
                     ├──► (all complete)
typecheck ──► build ──► test
```

Linting has no dependencies — it runs on source files directly. Typechecking and building can start immediately for packages without internal dependencies. Tests wait for builds because they import compiled output.

Run everything with a single command:

```bash
turbo run lint typecheck build test
```

Turborepo schedules all four task types optimally. Lint runs immediately across all packages in parallel. Builds start as soon as upstream dependencies finish. Tests kick off per-package as each build completes. On a clean run across 59 packages, this takes about 5 minutes. With cache hits, it drops to seconds.

You can also run tasks for a specific package:

```bash
turbo run build test --filter=websnap-reader
```

Or filter by what changed since a git ref:

```bash
turbo run build test --filter=...[HEAD~1]
```

This last command is gold for CI — only build and test what actually changed in the latest commit.

## Remote Caching for CI

Local caching speeds up your own machine. Remote caching speeds up your entire team and CI pipeline. When one developer builds a package, the cached output uploads to a shared store. When CI runs the same build, it downloads the cache instead of rebuilding.

Turborepo offers hosted remote caching through Vercel, or you can self-host with compatible servers. To enable it with Vercel:

```bash
npx turbo login
npx turbo link
```

For self-hosted options, projects like `turborepo-remote-cache` (an open-source Node.js server) let you use your own S3 bucket or similar storage.

In CI (GitHub Actions example):

```yaml
name: CI
on: [push, pull_request]

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npm ci
      - run: npx turbo run lint typecheck build test
        env:
          TURBO_TOKEN: ${{ secrets.TURBO_TOKEN }}
          TURBO_TEAM: ${{ vars.TURBO_TEAM }}
```

With remote caching enabled, our CI pipeline for 59 packages dropped from 18 minutes to under 3 minutes on average. Most runs hit the cache for 55+ packages and only rebuild the handful that changed.

## Publishing Workflow with Changesets

Building is one problem. Publishing is another. With 59 packages, you need a systematic way to track which packages changed, bump their versions, generate changelogs, and publish to npm.

Changesets handles this elegantly. Install it:

```bash
npm install @changesets/cli --save-dev
npx changeset init
```

When you make a change to a package, create a changeset:

```bash
npx changeset
```

This prompts you to select which packages changed and whether the change is a patch, minor, or major bump. It creates a markdown file in `.changeset/` describing the change.

When you are ready to release:

```bash
npx changeset version  # bumps versions, updates changelogs
turbo run build         # rebuild changed packages
npx changeset publish   # publish to npm
```

For full automation in CI, use the Changesets GitHub Action. It opens a "Version Packages" PR that accumulates changesets. Merging that PR triggers the publish.

The combination of Turborepo and Changesets means publishing 5 updated packages out of 59 involves: building only those 5 (cache hits for the rest), running their tests, bumping their versions, and publishing — all in under 2 minutes.

## Real Performance Gains from Our 59-Tool Setup

Here are the actual numbers from migrating our 59-package CLI monorepo to Turborepo:

| Metric | Before (bash scripts) | After (Turborepo) |
|---|---|---|
| Full build (cold) | 42 min | 3.1 min |
| Incremental build (1 pkg changed) | 42 min | 4.8 sec |
| Full test suite | 25 min | 4.2 min |
| Incremental test (1 pkg) | 25 min | 6.1 sec |
| CI pipeline (average) | 18 min | 2.8 min |
| CI pipeline (1 pkg change) | 18 min | 45 sec |
| Publish workflow | ~30 min manual | 1.5 min automated |

The cold build improvement comes from parallelism alone — 8 cores doing work simultaneously instead of one. The incremental improvements come from caching. The CI improvements combine both, plus remote cache sharing.

Beyond raw speed, the developer experience improvement is harder to quantify but equally important. When a build takes 42 minutes, you context-switch. You check email, browse Hacker News, lose focus. When it takes 5 seconds, you stay in flow. Over a week of active development, that difference compounds into hours of productive time recovered.

## Getting Started

If you maintain more than a few CLI tools in a monorepo, the migration path is simple:

1. Set up workspaces in your package manager if you haven't already.
2. Add `turbo.json` with your pipeline definition.
3. Replace your build/test/lint scripts with `turbo run` commands.
4. Add Changesets for version management.
5. Enable remote caching for CI.

The initial setup takes about an hour. The return on that investment shows up on the very first build. For a monorepo with 59 CLI tools, Turborepo turned our build infrastructure from a constant source of friction into something we barely think about — which is exactly what build tooling should be.
