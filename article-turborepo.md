# Turborepo for CLI Monorepos: Parallel Builds with Caching

If you maintain more than a couple of CLI tools, you have already felt the pain: shared utility packages, duplicated build scripts, serial CI runs that take fifteen minutes when they should take two. Turborepo solves this by bringing intelligent task scheduling, content-aware caching, and remote cache sharing to any monorepo — including one full of Node.js CLI tools.

This guide walks through setting up Turborepo for a real CLI monorepo, configuring the pipeline, enabling remote caching, running filtered builds, understanding the dependency graph, and measuring the speedups you can actually expect.

## Why Turborepo for CLIs?

Most monorepo tooling targets web applications. Turborepo is different because it operates at the task level, not the framework level. It does not care whether your packages produce React components or executable binaries. It cares about three things: what tasks exist, what depends on what, and whether the inputs have changed since the last run.

For a CLI monorepo this means:

- **Parallel builds** across independent CLI packages with zero configuration beyond a task graph.
- **Content-aware hashing** so that rebuilding `cli-auth` does not trigger a rebuild of `cli-deploy` unless `cli-deploy` actually depends on `cli-auth`.
- **Remote caching** so that CI and every developer on the team share the same cache. Build it once, use it everywhere.

## Project Setup

Start with an existing monorepo or scaffold one:

```bash
npx create-turbo@latest cli-monorepo
cd cli-monorepo
```

A typical CLI monorepo structure looks like this:

```
cli-monorepo/
  packages/
    shared-utils/     # Common parsing, logging, config helpers
    cli-auth/         # Authentication CLI tool
    cli-deploy/       # Deployment CLI tool
    cli-migrate/      # Database migration CLI tool
  turbo.json
  package.json
```

Each package has its own `package.json` with standard scripts — `build`, `test`, `lint`. The root `package.json` declares the workspaces:

```json
{
  "workspaces": ["packages/*"],
  "devDependencies": {
    "turbo": "^2.4.0"
  }
}
```

Install dependencies and verify Turborepo picks up your workspace packages:

```bash
npm install
npx turbo run build --dry
```

The dry run prints the task graph without executing anything. You should see each package's `build` task listed with its dependencies resolved.

## Configuring turbo.json

The pipeline configuration is the heart of Turborepo. Create or edit `turbo.json` in the repository root:

```json
{
  "$schema": "https://turbo.build/schema.json",
  "globalDependencies": [".env", "tsconfig.base.json"],
  "tasks": {
    "build": {
      "dependsOn": ["^build"],
      "inputs": ["src/**", "tsconfig.json", "package.json"],
      "outputs": ["dist/**"]
    },
    "test": {
      "dependsOn": ["build"],
      "inputs": ["src/**", "tests/**", "jest.config.*"],
      "outputs": [],
      "cache": true
    },
    "lint": {
      "inputs": ["src/**", ".eslintrc.*"],
      "outputs": [],
      "cache": true
    },
    "typecheck": {
      "dependsOn": ["^build"],
      "inputs": ["src/**", "tsconfig.json"],
      "outputs": [],
      "cache": true
    }
  }
}
```

Key details:

- **`"^build"` in `dependsOn`** means "run `build` in all upstream dependencies first." If `cli-deploy` depends on `shared-utils`, Turborepo builds `shared-utils` before `cli-deploy` — automatically.
- **`inputs`** defines which files affect the cache hash. Changing a README does not bust the build cache.
- **`outputs`** tells Turborepo what to store in (and restore from) the cache. For CLI tools this is typically the `dist/` directory containing compiled JavaScript.
- **`globalDependencies`** lists files that, when changed, invalidate every task's cache. Use this sparingly for truly global config like a shared tsconfig base or environment file.

## The Dependency Graph

Run the following to visualize what Turborepo sees:

```bash
npx turbo run build --graph=graph.svg
```

This produces an SVG of the task dependency graph. For our example monorepo, it reveals that `cli-auth`, `cli-deploy`, and `cli-migrate` all depend on `shared-utils`, but are independent of each other. Turborepo will build `shared-utils` first, then build all three CLI packages in parallel.

Understanding the graph is critical for optimization. If you accidentally make `cli-deploy` depend on `cli-auth` in `package.json`, the graph shows it and you lose parallelism. Keep dependencies minimal and the graph wide, not deep.

## Remote Caching

Local caching is automatic — Turborepo stores task outputs in `node_modules/.cache/turbo`. But the real power comes from remote caching, where CI pipelines and teammates share results.

### Using Vercel Remote Cache

```bash
npx turbo login
npx turbo link
```

This authenticates with Vercel and links your repository. Every subsequent `turbo run` pushes and pulls cache artifacts from the cloud. When a colleague runs the same build with the same inputs, the result downloads in seconds instead of compiling from scratch.

### Self-Hosted Remote Cache

If you cannot use Vercel, self-host with `turbo-remote-cache-server` or Ducktape:

```bash
# In your infrastructure
docker run -p 8080:8080 ducktors/turborepo-remote-cache

# In the monorepo
TURBO_API=http://your-cache-server:8080 \
TURBO_TOKEN=your-secret-token \
TURBO_TEAM=your-team \
npx turbo run build
```

Set these as environment variables in CI and every pipeline stage benefits from shared caching.

## Filtered Runs

In a monorepo with twenty CLI packages, you rarely need to build everything. Turborepo's `--filter` flag is precise:

```bash
# Build only cli-deploy and its dependencies
npx turbo run build --filter=cli-deploy...

# Build only packages that changed since main
npx turbo run build --filter=...[origin/main]

# Test only packages in the packages/cli-* directory
npx turbo run test --filter='./packages/cli-*'

# Build everything that cli-auth depends on, but not cli-auth itself
npx turbo run build --filter=...^cli-auth
```

The `...` syntax means "include dependencies." Combining it with git ref ranges (`[origin/main]`) gives you CI builds that only run what changed — essential for keeping PR pipelines fast.

A typical CI configuration:

```yaml
# .github/workflows/ci.yml
- name: Build affected packages
  run: npx turbo run build test lint --filter=...[origin/main] --cache-dir=.turbo-cache

- name: Cache Turborepo
  uses: actions/cache@v4
  with:
    path: .turbo-cache
    key: turbo-${{ github.sha }}
    restore-keys: turbo-
```

## Real Speedups

Here are benchmarks from a CLI monorepo with eight packages, each averaging 4 seconds to build and 12 seconds to test:

| Scenario | Without Turborepo | With Turborepo | Speedup |
|---|---|---|---|
| Full build (cold cache) | 32s (serial) | 11s (parallel) | 2.9x |
| Full build (warm cache) | 32s | 0.4s | 80x |
| Single package change | 32s (rebuild all) | 4.2s (one package) | 7.6x |
| CI with remote cache hit | 32s + 96s tests | 1.2s | 106x |

The cold-cache parallel speedup depends on your dependency graph width. Eight independent packages with a shared-utils bottleneck yields roughly 3x. The warm-cache speedup is where Turborepo transforms your workflow — sub-second "builds" that simply restore cached artifacts.

Remote caching multiplies this across your team. When one developer builds `shared-utils@abc123`, every other developer and every CI run with the same hash skips the build entirely.

## Practical Tips

**Pin turbo version in CI.** Cache hashes change between Turborepo versions, which busts your remote cache. Use an exact version in `devDependencies`.

**Keep `inputs` explicit.** The default hashes all files in a package. Adding `inputs` narrows the hash to source files only, preventing cache misses from documentation edits or changelog updates.

**Use `--concurrency` wisely.** Turborepo defaults to 10 concurrent tasks. On memory-constrained CI runners, lower it: `npx turbo run build --concurrency=4`.

**Profile slow tasks.** Run `npx turbo run build --profile=profile.json` and load the output in Chrome DevTools (or `speedscope.app`) to see exactly where time is spent across the task graph.

**Separate `typecheck` from `build`.** TypeScript type-checking is slow and does not produce output files. Running it as a separate cached task means a source change that does not affect types skips the check entirely on the next run.

## Conclusion

Turborepo turns a CLI monorepo from a serial bottleneck into a parallelized, cached pipeline. Setup takes under ten minutes: install the package, write a `turbo.json` pipeline, and enable remote caching. The dependency graph ensures correct ordering without manual coordination. Filtered runs keep CI fast as the monorepo grows. And with warm caches delivering sub-second build times, the developer experience goes from "wait for the build" to "it's already done."

For CLI monorepos specifically, where packages are often independent and compilation is straightforward, the parallelism gains are immediate and the caching gains are dramatic. If you are still running `npm run build` in a loop across packages, Turborepo is the single highest-leverage change you can make to your workflow.
