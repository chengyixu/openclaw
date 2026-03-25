# End-to-End Testing Your CLI Tool's Output with Playwright

You wrote unit tests for every function. You mocked the filesystem, stubbed HTTP calls, and achieved 95% coverage. Then a user filed a bug: the tool prints raw ANSI codes on Windows, the `--json` flag outputs malformed JSON when the input is empty, and the error message for a missing config file says `undefined` instead of a filename.

Unit tests didn't catch any of that. End-to-end tests would have.

This article covers practical patterns for E2E testing CLI tools in Node.js, including stdout/stderr snapshots, exit codes, interactive prompts, JSON output parsing, and CI integration with GitHub Actions.

## Why E2E Test CLI Output?

Unit tests verify internal logic. E2E tests verify what the user actually sees. The gap between the two is where CLI bugs hide:

- **String assembly bugs** -- a template literal interpolates `undefined` because a variable was renamed but the output string wasn't updated.
- **Exit code mismatches** -- your tool returns 0 on failure because an async error was swallowed.
- **Broken pipes** -- streaming output crashes when piped to `head` because EPIPE isn't handled.
- **Flag interaction** -- `--verbose` combined with `--json` produces output that is neither human-readable nor valid JSON.

E2E tests run the compiled binary the same way a user would. If the test passes, you know the shipped artifact works.

## The Core Pattern: child_process.exec

Every CLI E2E test follows the same skeleton: spawn the tool, capture stdout/stderr, check the exit code.

```js
const { exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);

function runCLI(args = '', options = {}) {
  const cmd = `node ./bin/cli.js ${args}`;
  return new Promise((resolve) => {
    exec(cmd, { timeout: 10000, ...options }, (error, stdout, stderr) => {
      resolve({
        stdout: stdout.trim(),
        stderr: stderr.trim(),
        exitCode: error ? error.code : 0,
      });
    });
  });
}
```

This wrapper never rejects -- it always resolves with the output and exit code. That way your test assertions stay clean:

```js
const result = await runCLI('--version');
expect(result.stdout).toMatch(/^\d+\.\d+\.\d+$/);
expect(result.exitCode).toBe(0);
```

## Snapshot Testing stdout Output

Snapshot tests lock in the exact output your CLI produces. If someone changes a log message or tweaks formatting, the snapshot diff shows exactly what changed.

```js
// __tests__/output.test.js
const { runCLI } = require('./helpers');

describe('CLI output', () => {
  test('help text matches snapshot', async () => {
    const { stdout } = await runCLI('--help');
    expect(stdout).toMatchSnapshot();
  });

  test('scan results format', async () => {
    const { stdout } = await runCLI('scan ./fixtures/sample-project');
    // Strip dynamic values before snapshotting
    const normalized = stdout
      .replace(/in \d+ms/g, 'in XXms')
      .replace(/\d{4}-\d{2}-\d{2}/g, 'YYYY-MM-DD');
    expect(normalized).toMatchSnapshot();
  });
});
```

**Key tip:** Normalize timestamps, durations, and absolute paths before snapshotting. Otherwise your snapshots break on every run or every machine.

For stripping ANSI color codes (important for cross-platform consistency):

```js
function stripAnsi(str) {
  return str.replace(
    /[\u001b\u009b][[()#;?]*(?:\d{1,4}(?:;\d{0,4})*)?[\dA-ORZcf-nq-uy=><~]/g,
    ''
  );
}
```

## Testing Error Messages and Exit Codes

Error paths matter more than happy paths for CLI tools. Users diagnose problems by reading error messages. A bad error message means a support ticket.

```js
describe('error handling', () => {
  test('missing required argument', async () => {
    const { stderr, exitCode } = await runCLI('');
    expect(exitCode).toBe(1);
    expect(stderr).toContain('Error: missing required argument');
    expect(stderr).toContain('Usage:');
  });

  test('file not found shows filename', async () => {
    const { stderr, exitCode } = await runCLI('scan /nonexistent/path');
    expect(exitCode).toBe(1);
    expect(stderr).toContain('/nonexistent/path');
    expect(stderr).toContain('no such file or directory');
  });

  test('invalid flag exits with code 2', async () => {
    const { stderr, exitCode } = await runCLI('--bogus-flag');
    expect(exitCode).toBe(2);
    expect(stderr).toMatch(/unknown option/i);
  });

  test('network error is human-readable', async () => {
    const { stderr, exitCode } = await runCLI('fetch --url http://localhost:1', {
      env: { ...process.env, NODE_ENV: 'test' },
    });
    expect(exitCode).toBe(1);
    expect(stderr).not.toContain('ECONNREFUSED'); // raw Node error
    expect(stderr).toContain('Could not connect');  // user-friendly
  });
});
```

**Test exit codes explicitly.** Many CI systems only check whether the process exited 0 or non-zero. If your tool uses distinct exit codes (1 for runtime errors, 2 for usage errors), test that contract.

## Testing Interactive Prompts with stdin Writes

Interactive CLIs that prompt for input need `spawn` instead of `exec`, so you can write to stdin at the right time.

```js
const { spawn } = require('child_process');

function runInteractive(args, inputs = []) {
  return new Promise((resolve) => {
    const child = spawn('node', ['./bin/cli.js', ...args.split(' ')], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (data) => {
      stdout += data.toString();
      // Send next input when we see a prompt
      if (inputs.length > 0 && stdout.includes('?')) {
        const input = inputs.shift();
        child.stdin.write(input + '\n');
      }
    });

    child.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    child.on('close', (code) => {
      resolve({ stdout: stdout.trim(), stderr: stderr.trim(), exitCode: code });
    });

    // Timeout safety net
    setTimeout(() => {
      child.kill();
      resolve({ stdout, stderr, exitCode: null, timedOut: true });
    }, 15000);
  });
}

// Usage in tests
test('interactive init wizard', async () => {
  const { stdout, exitCode } = await runInteractive('init', [
    'my-project',  // project name prompt
    'MIT',         // license prompt
    'yes',         // confirm prompt
  ]);

  expect(exitCode).toBe(0);
  expect(stdout).toContain('Project initialized');
});
```

**Watch out for prompt detection.** The example above triggers on `?`, but your prompts might use a different pattern. Match against the actual prompt text for reliability:

```js
child.stdout.on('data', (data) => {
  stdout += data.toString();
  if (stdout.includes('Project name:') && inputs.length > 0) {
    child.stdin.write(inputs.shift() + '\n');
  }
});
```

## Testing JSON Output Mode

Many CLI tools offer a `--json` flag for machine-readable output. Test that the output is valid JSON and has the expected shape.

```js
describe('JSON output mode', () => {
  test('--json produces valid JSON', async () => {
    const { stdout, exitCode } = await runCLI('scan ./fixtures/sample --json');
    expect(exitCode).toBe(0);

    let parsed;
    expect(() => {
      parsed = JSON.parse(stdout);
    }).not.toThrow();

    expect(parsed).toHaveProperty('results');
    expect(Array.isArray(parsed.results)).toBe(true);
  });

  test('--json errors are also JSON', async () => {
    const { stdout, stderr, exitCode } = await runCLI('scan /bad/path --json');
    expect(exitCode).toBe(1);

    // Error should be on stderr, also as JSON
    const errorObj = JSON.parse(stderr);
    expect(errorObj).toHaveProperty('error');
    expect(errorObj.error).toContain('no such file');
  });

  test('JSON output has no extra text', async () => {
    const { stdout } = await runCLI('list --json');
    // No debug logs, no blank lines before/after
    expect(stdout).toMatch(/^\[[\s\S]*\]$|^\{[\s\S]*\}$/);
  });

  test('empty results return empty array, not null', async () => {
    const { stdout } = await runCLI('scan ./fixtures/empty-dir --json');
    const parsed = JSON.parse(stdout);
    expect(parsed.results).toEqual([]);
  });
});
```

That last test catches a real bug: many tools return `null` or `undefined` for empty results in JSON mode because the code does `JSON.stringify(results)` and `results` was never initialized to `[]`.

## CI Integration with GitHub Actions

Here is a workflow that runs your CLI E2E tests on every push and PR, across Node 18, 20, and 22, on all three platforms:

```yaml
# .github/workflows/cli-e2e.yml
name: CLI E2E Tests

on:
  push:
    branches: [main]
  pull_request:

jobs:
  e2e:
    strategy:
      matrix:
        os: [ubuntu-latest, macos-latest, windows-latest]
        node: [18, 20, 22]
    runs-on: ${{ matrix.os }}

    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: ${{ matrix.node }}
      - run: npm ci
      - run: npm run build --if-present
      - run: npm test -- --testPathPattern='e2e'
        env:
          FORCE_COLOR: 0   # Disable colors for consistent snapshots
          CI: true

  e2e-global-install:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npm ci && npm link
      - name: Test global binary
        run: |
          # Verify the bin name resolves
          which my-tool
          # Run a smoke test against the globally installed binary
          my-tool --version
          my-tool --help
          my-tool scan ./fixtures/sample
```

**Two things to note:**

1. **`FORCE_COLOR: 0`** -- This disables chalk/kleur/picocolors output so snapshots are portable. Without this, your tests pass locally (color terminal) and fail in CI (non-TTY), or vice versa.
2. **The separate `e2e-global-install` job** -- This catches `bin` field misconfigurations in `package.json`. Your tool might work fine with `node ./bin/cli.js` but fail when installed globally because the bin path is wrong.

## Putting It Together: A Real Test Suite

Here is a condensed but complete test file modeled on the patterns used in our published tools:

```js
// __tests__/e2e.test.js
const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const CLI = path.resolve(__dirname, '../bin/cli.js');
const FIXTURES = path.resolve(__dirname, 'fixtures');

function run(args, opts = {}) {
  try {
    const stdout = execSync(`node ${CLI} ${args}`, {
      encoding: 'utf-8',
      timeout: 10000,
      env: { ...process.env, FORCE_COLOR: '0', ...opts.env },
      cwd: opts.cwd || FIXTURES,
    });
    return { stdout: stdout.trim(), exitCode: 0 };
  } catch (err) {
    return {
      stdout: (err.stdout || '').trim(),
      stderr: (err.stderr || '').trim(),
      exitCode: err.status,
    };
  }
}

describe('e2e', () => {
  test('--version prints semver', () => {
    const { stdout, exitCode } = run('--version');
    expect(exitCode).toBe(0);
    expect(stdout).toMatch(/^\d+\.\d+\.\d+/);
  });

  test('--help includes all commands', () => {
    const { stdout } = run('--help');
    expect(stdout).toContain('scan');
    expect(stdout).toContain('init');
    expect(stdout).toContain('--json');
  });

  test('scan produces correct summary', () => {
    const { stdout, exitCode } = run('scan .');
    expect(exitCode).toBe(0);
    expect(stdout).toContain('files scanned');
    expect(stdout).toMatch(/\d+ issues? found/);
  });

  test('--json output is parseable', () => {
    const { stdout } = run('scan . --json');
    const data = JSON.parse(stdout);
    expect(data).toHaveProperty('files');
    expect(data).toHaveProperty('issues');
  });

  test('writes output file when --out is set', () => {
    const outPath = path.join(FIXTURES, 'test-output.json');
    run(`scan . --json --out ${outPath}`);
    expect(fs.existsSync(outPath)).toBe(true);
    const content = JSON.parse(fs.readFileSync(outPath, 'utf-8'));
    expect(content).toHaveProperty('files');
    fs.unlinkSync(outPath);
  });

  test('bad path exits 1 with clear message', () => {
    const { stderr, exitCode } = run('scan /no/such/path');
    expect(exitCode).toBe(1);
    expect(stderr).toContain('/no/such/path');
  });
});
```

This takes under 5 seconds to run, covers the critical paths, and catches the kinds of regressions that unit tests miss.

## Wrapping Up

E2E testing a CLI tool is not complicated. The core loop is: spawn the process, capture output, assert. What makes it valuable is that you are testing the real artifact -- the same binary your users install.

Start with three tests: `--version` prints a version, `--help` includes your commands, and one happy-path run produces expected output. That alone catches packaging bugs, broken bin entries, and import errors before your users do.

Add error path tests, JSON output validation, and interactive prompt tests as your tool grows. Run them cross-platform in CI. The investment is small and the payoff is immediate: fewer issues filed, faster iteration, and confidence that what you ship actually works.
