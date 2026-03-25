# Vitest Workspaces: Testing Multiple CLI Tools in a Monorepo

When you maintain a monorepo containing several CLI tools, testing becomes a coordination problem. Each package has its own dependencies, its own entry points, and its own quirks — but you want a single command that runs every test suite, merges coverage, and finishes fast. Vitest Workspaces solve exactly this. Instead of wiring together multiple test runners or writing shell scripts that invoke Vitest once per package, you declare a workspace file at the repo root and let Vitest handle discovery, isolation, and parallelism for you.

## The Problem with Flat Configs

A naive approach is to drop a single `vitest.config.ts` at the root and point it at every test file in the tree. This breaks down quickly. Your CLI tools likely have different TypeScript path aliases, different environment requirements (one tool shells out to `git`, another reads from stdin), and different setup files. Lumping them into one config means every test shares the same `resolve.alias`, the same `setupFiles`, and the same environment — a recipe for mysterious failures and slow debugging.

## Introducing vitest.workspace.ts

Vitest recognizes a `vitest.workspace.ts` (or `.js`, `.json`) file at the repository root. This file exports an array of project definitions. Each definition can be an inline config object or a glob pattern that points to per-package config files.

Here is a workspace file for a monorepo with three CLI tools — `websnap-reader`, `ghbounty`, and `pricemon`:

```ts
// vitest.workspace.ts
import { defineWorkspace } from 'vitest/config'

export default defineWorkspace([
  'packages/websnap-reader',
  'packages/ghbounty',
  'packages/pricemon',
])
```

When you list directory paths like this, Vitest looks for a `vitest.config.ts` (or `vite.config.ts`) inside each directory. If it finds one, that config governs the tests for that package. If it does not find one, Vitest falls back to default settings scoped to that directory.

For more control, you can use inline definitions:

```ts
import { defineWorkspace } from 'vitest/config'

export default defineWorkspace([
  {
    test: {
      name: 'websnap-reader',
      root: './packages/websnap-reader',
      environment: 'node',
      include: ['src/**/*.test.ts'],
    },
  },
  {
    test: {
      name: 'ghbounty',
      root: './packages/ghbounty',
      environment: 'node',
      include: ['tests/**/*.spec.ts'],
      setupFiles: ['./tests/setup.ts'],
    },
  },
  {
    test: {
      name: 'pricemon',
      root: './packages/pricemon',
      environment: 'node',
      include: ['__tests__/**/*.test.ts'],
    },
  },
])
```

The `name` field is what appears in the terminal output, so you can immediately tell which package a failing test belongs to.

## Per-Package Configs

Each package can carry its own `vitest.config.ts` for settings that only apply locally. A typical per-package config for a CLI tool looks like this:

```ts
// packages/ghbounty/vitest.config.ts
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['tests/**/*.spec.ts'],
    testTimeout: 15_000,
    setupFiles: ['./tests/setup.ts'],
    env: {
      GITHUB_TOKEN: 'test-token-fake',
      CI: 'true',
    },
  },
})
```

CLI tools often need longer timeouts because they spawn child processes. Setting `testTimeout` per package avoids inflating the timeout globally. The `env` block lets you inject fake tokens so tests never hit real APIs.

## Shared Test Utilities

Duplicating helpers across packages is wasteful. Create a shared utilities package at `packages/test-utils` and import from it:

```ts
// packages/test-utils/src/cli-runner.ts
import { execaCommand } from 'execa'
import path from 'node:path'

export async function runCLI(packageDir: string, args: string) {
  const bin = path.join(packageDir, 'dist', 'index.js')
  const result = await execaCommand(`node ${bin} ${args}`, {
    reject: false,
    timeout: 10_000,
  })
  return {
    stdout: result.stdout,
    stderr: result.stderr,
    exitCode: result.exitCode,
  }
}

export function createTempFixture(files: Record<string, string>) {
  // Creates a temporary directory populated with the given files.
  // Returns the directory path and a cleanup function.
  const os = require('node:os')
  const fs = require('node:fs')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fixture-'))
  for (const [name, content] of Object.entries(files)) {
    const filePath = path.join(dir, name)
    fs.mkdirSync(path.dirname(filePath), { recursive: true })
    fs.writeFileSync(filePath, content)
  }
  return { dir, cleanup: () => fs.rmSync(dir, { recursive: true, force: true }) }
}
```

In any package's test file, you import directly:

```ts
import { runCLI, createTempFixture } from '@monorepo/test-utils'
```

This works because your root `tsconfig.json` maps the alias, and Vitest resolves it through the workspace's Vite config.

## Parallel Runs

By default, Vitest Workspaces run all projects in parallel. Each project gets its own worker pool, and within each project tests are parallelized according to the normal Vitest rules. For CPU-bound test suites this is ideal — three CLI tool suites that each take 8 seconds finish in roughly 8 seconds total, not 24.

If your CLI tests compete for shared resources (a port, a temp directory with a fixed name, a mock server), you can isolate them:

```ts
// vitest.workspace.ts — force one project to run alone
export default defineWorkspace([
  {
    test: {
      name: 'pricemon',
      root: './packages/pricemon',
      sequence: { concurrent: false },
      pool: 'forks',  // full process isolation
    },
  },
  'packages/websnap-reader',
  'packages/ghbounty',
])
```

Using `pool: 'forks'` gives each test file its own process, preventing state leakage when a CLI tool mutates global singletons or environment variables.

## Coverage Merging

Each project produces its own coverage data. Vitest merges them automatically when you enable coverage at the root level. Add this to a root `vitest.config.ts` (separate from the workspace file):

```ts
// vitest.config.ts (root)
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'html'],
      reportsDirectory: './coverage',
      include: ['packages/*/src/**/*.ts'],
      exclude: ['**/*.test.ts', '**/*.spec.ts', '**/test-utils/**'],
    },
  },
})
```

Run `vitest --coverage` and you get a single merged report in `./coverage`. The HTML report shows per-file coverage across all packages, making it easy to spot untested code paths in any CLI tool. In CI, the `json-summary` reporter feeds into tools like Codecov or Coveralls.

## Putting It All Together

Your final repository structure looks like this:

```
monorepo/
  vitest.workspace.ts          # defines all projects
  vitest.config.ts             # root coverage settings
  packages/
    websnap-reader/
      vitest.config.ts         # package-specific config
      src/
      tests/
    ghbounty/
      vitest.config.ts
      src/
      tests/
    pricemon/
      vitest.config.ts
      src/
      tests/
    test-utils/
      src/
        cli-runner.ts
        fixtures.ts
```

A single command at the root — `npx vitest` — discovers every workspace project, runs all tests in parallel across packages, and produces a unified coverage report. In watch mode, Vitest only reruns tests affected by the files you changed, scoped to the correct package.

Vitest Workspaces turn a monorepo's testing story from "a mess of scripts" into a single, fast, well-organized pipeline. Define the workspace once, give each package the config it needs, share utilities through a common package, and let the runner handle the rest.
