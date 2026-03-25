# Testing CLI Tools with Vitest: Fast, Modern, and Type-Safe

Command-line tools deserve the same testing rigor as web applications. Yet most CLI developers ship code tested only by running it manually in the terminal and eyeballing the output. That approach breaks the moment you refactor a flag parser or change a default value.

Vitest changes the equation. It brings sub-second startup, native TypeScript support, and a Jest-compatible API to the table -- making it the fastest path from zero to a fully tested CLI project. In this guide, we will walk through setting up Vitest for a CLI tool, writing unit and integration tests, mocking system-level modules, and using snapshots to lock down your output format.

## Why Vitest Over Jest for CLI Testing

Jest remains a solid choice, but CLI projects expose its weaknesses. Jest's cold start time (often 2-4 seconds) adds up when you are iterating on a tool that already runs in milliseconds. Transforming TypeScript requires extra plumbing -- ts-jest or @swc/jest -- and the configuration surface area grows.

Vitest eliminates that friction:

- **Native ESM and TypeScript.** Vitest uses Vite's transform pipeline. Write `.ts` files, import ESM modules, and everything works without a separate compiler step.
- **Fast watch mode.** File changes trigger only affected tests, typically in under 200ms. For CLI development, where you tweak a flag and immediately want to see whether your tests still pass, this is transformative.
- **Jest-compatible API.** `describe`, `it`, `expect`, `vi.mock` -- the migration cost from Jest is near zero.
- **Built-in coverage.** No need to install `jest --coverage` plugins separately. Run `vitest --coverage` and get Istanbul or v8 reports out of the box.

For a CLI tool where rapid iteration matters and TypeScript is the default language, Vitest is the obvious choice.

## Setup: vitest.config.ts for CLI Projects

Start by installing Vitest:

```bash
npm install -D vitest
```

Create a `vitest.config.ts` at the project root:

```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/index.ts'],
    },
    testTimeout: 10000,
  },
});
```

Key choices here:

- **`environment: 'node'`** -- CLI tools run in Node, not a browser DOM. This is the default, but being explicit avoids surprises.
- **`globals: true`** -- lets you write `describe` and `it` without importing them in every file.
- **`testTimeout: 10000`** -- CLI integration tests sometimes spawn processes that take a few seconds. A generous timeout prevents flaky failures.
- **Coverage excludes `src/index.ts`** -- your entry point is typically a thin wrapper that calls into handlers. Testing it directly adds little value and complicates coverage metrics.

Add scripts to `package.json`:

```json
{
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest",
    "test:coverage": "vitest run --coverage"
  }
}
```

## Testing Command Handlers as Pure Functions

The single best architectural decision you can make for a testable CLI is separating your command logic from your argument parser. Instead of putting business logic inside a Yargs or Commander callback, extract it into a pure function.

```typescript
// src/handlers/greet.ts
export interface GreetOptions {
  name: string;
  uppercase: boolean;
}

export function greet(options: GreetOptions): string {
  const message = `Hello, ${options.name}!`;
  return options.uppercase ? message.toUpperCase() : message;
}
```

Now the test is trivial:

```typescript
// src/handlers/greet.test.ts
import { greet } from './greet';

describe('greet handler', () => {
  it('returns a greeting with the given name', () => {
    expect(greet({ name: 'Ada', uppercase: false })).toBe('Hello, Ada!');
  });

  it('uppercases the greeting when the flag is set', () => {
    expect(greet({ name: 'Ada', uppercase: true })).toBe('HELLO, ADA!');
  });

  it('handles empty name gracefully', () => {
    expect(greet({ name: '', uppercase: false })).toBe('Hello, !');
  });
});
```

No mocking. No process spawning. These tests run in microseconds and catch the logic errors that matter most. This pattern scales to complex commands: your handler takes a typed options object and returns a result. The CLI framework is just the glue.

## Integration Tests with execSync

Unit tests cover logic. Integration tests verify that your CLI actually works when invoked as a subprocess -- that flags are parsed correctly, exit codes are right, and stdout contains expected output.

```typescript
// tests/integration/cli.test.ts
import { execSync } from 'child_process';
import { resolve } from 'path';

const CLI = resolve(__dirname, '../../dist/index.js');

function run(args: string): { stdout: string; exitCode: number } {
  try {
    const stdout = execSync(`node ${CLI} ${args}`, {
      encoding: 'utf-8',
      timeout: 5000,
    });
    return { stdout: stdout.trim(), exitCode: 0 };
  } catch (error: any) {
    return {
      stdout: (error.stdout || error.stderr || '').trim(),
      exitCode: error.status ?? 1,
    };
  }
}

describe('CLI integration', () => {
  it('prints a greeting', () => {
    const result = run('greet --name Ada');
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('Hello, Ada!');
  });

  it('exits with code 1 on missing required flag', () => {
    const result = run('greet');
    expect(result.exitCode).toBe(1);
    expect(result.stdout).toContain('--name');
  });

  it('prints version', () => {
    const result = run('--version');
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
```

The `run` helper wraps `execSync` and normalizes both success and failure cases. This pattern is reusable across every command in your CLI.

One practical note: make sure you build your project before running integration tests. Add a `beforeAll` hook or a `pretest` script that runs `tsc` or your bundler.

## Snapshot Testing CLI Output

Snapshot tests are underused in CLI projects. They are perfect for locking down help text, error messages, and formatted output tables. If someone changes a flag description, the snapshot diff will catch it.

```typescript
describe('help output', () => {
  it('matches the expected help text', () => {
    const result = run('--help');
    expect(result.stdout).toMatchSnapshot();
  });

  it('matches the greet subcommand help', () => {
    const result = run('greet --help');
    expect(result.stdout).toMatchSnapshot();
  });
});
```

On the first run, Vitest creates a `__snapshots__` directory with the recorded output. On subsequent runs, it compares. When you intentionally change the help text, update snapshots with:

```bash
vitest run --update
```

Snapshots also work well for formatted data. If your CLI outputs JSON or tables, a snapshot ensures the structure stays consistent across releases.

## Mocking fs, child_process, and fetch

CLI tools interact heavily with the filesystem, spawn subprocesses, and call APIs. Vitest's `vi.mock` handles all three.

### Mocking the filesystem

```typescript
import { describe, it, expect, vi } from 'vitest';
import { readConfig } from '../src/config';

vi.mock('fs', () => ({
  readFileSync: vi.fn().mockReturnValue('{"port": 3000}'),
  existsSync: vi.fn().mockReturnValue(true),
}));

describe('readConfig', () => {
  it('parses the config file', () => {
    const config = readConfig('/fake/path/config.json');
    expect(config.port).toBe(3000);
  });
});
```

### Mocking child_process

```typescript
import { execSync } from 'child_process';

vi.mock('child_process', () => ({
  execSync: vi.fn().mockReturnValue('v18.17.0\n'),
}));

describe('node version check', () => {
  it('detects the node version', () => {
    const version = execSync('node --version', { encoding: 'utf-8' });
    expect(version.trim()).toBe('v18.17.0');
  });
});
```

### Mocking fetch

```typescript
const mockFetch = vi.fn().mockResolvedValue({
  ok: true,
  json: () => Promise.resolve({ data: [1, 2, 3] }),
});

vi.stubGlobal('fetch', mockFetch);

describe('API call', () => {
  it('fetches data from the API', async () => {
    const { fetchData } = await import('../src/api');
    const result = await fetchData('https://api.example.com/items');
    expect(result.data).toHaveLength(3);
    expect(mockFetch).toHaveBeenCalledWith('https://api.example.com/items', expect.any(Object));
  });
});
```

A tip: use `vi.stubGlobal` for globals like `fetch` and `process.exit`. Use `vi.mock` for module-level imports. Mixing them up leads to confusing behavior where mocks silently do nothing.

## Coverage Reporting

Coverage is not just a vanity metric for CLI tools. It tells you which flags, edge cases, and error paths you have not tested. With Vitest, enabling it takes one flag:

```bash
vitest run --coverage
```

The config we set up earlier uses the `v8` provider, which is faster than Istanbul and produces accurate results for Node.js code. The `lcov` reporter generates files compatible with VS Code extensions and CI services like Codecov.

Aim for these targets in a CLI project:

- **Handlers**: 90%+ coverage. These are pure functions and should be easy to test exhaustively.
- **Argument parsing glue**: 50-70%. Integration tests cover this indirectly. You do not need to unit-test every Yargs configuration line.
- **Entry point**: Skip it. Your `index.ts` is just a bootstrap file.

Add a coverage threshold to `vitest.config.ts` to enforce standards:

```typescript
coverage: {
  provider: 'v8',
  reporter: ['text', 'lcov'],
  thresholds: {
    statements: 80,
    branches: 75,
    functions: 80,
    lines: 80,
  },
},
```

If coverage drops below these thresholds, the test run fails. This prevents gradual erosion of test quality.

## Watch Mode During Development

This is where Vitest truly shines for CLI development. Run:

```bash
vitest
```

That is it. Vitest enters watch mode, monitors your source and test files, and re-runs only the affected tests when you save. The feedback loop is nearly instant.

During active development, the workflow looks like this:

1. Write a handler function.
2. Write a test for it.
3. Save. Vitest runs the test in under 200ms.
4. See red. Fix the function. Save. See green.
5. Move to the next command.

You can filter tests interactively by pressing `t` to filter by test name or `p` to filter by file path. When you are deep in a specific command handler, filtering to just that file eliminates noise.

For CI, use `vitest run` (no watch mode). For local development, plain `vitest` is the default and the right choice.

## Putting It All Together

A well-tested CLI project structure looks like this:

```
my-cli/
  src/
    handlers/
      greet.ts
      greet.test.ts
      deploy.ts
      deploy.test.ts
    utils/
      config.ts
      config.test.ts
    index.ts
  tests/
    integration/
      cli.test.ts
  vitest.config.ts
  package.json
```

Handlers are pure functions with co-located unit tests. Integration tests live in a separate directory and exercise the built CLI as a subprocess. Coverage and snapshots keep everything honest.

The total setup cost is about 15 minutes. After that, every change you make to your CLI is validated instantly. No more manual testing in the terminal. No more shipping broken flags. Just fast, type-safe, modern tests that actually catch the bugs that matter.
