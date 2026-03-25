# Code Coverage for CLI Tools: c8, Istanbul, and Node.js Built-in

Code coverage tells you which lines of your application actually execute during tests. For CLI tools, where logic flows through argument parsers, file I/O handlers, and error paths, uncovered code is a direct risk. A CLI that silently fails on an edge case is worse than a library that throws — users lose trust fast. This guide walks through three practical approaches to measuring coverage in Node.js CLI projects: the built-in V8 coverage, c8, and Istanbul/nyc.

## Node.js Built-in V8 Coverage

Since Node.js 22.x, the `--experimental-test-coverage` flag provides zero-dependency coverage reporting when paired with the built-in test runner.

```bash
node --experimental-test-coverage --test ./test/**/*.test.js
```

This uses V8's native code coverage instrumentation under the hood. The output lands directly in your terminal as a summary table showing file-level line and branch percentages. No extra packages, no configuration files.

For CLI tools specifically, this matters because many are designed to be lightweight with minimal dependencies. Adding a coverage tool that pulls in 40 transitive packages defeats the purpose. The built-in approach keeps your devDependencies clean.

However, there are limitations. The reporting formats are basic — you get a text summary and experimental lcov output via `--test-coverage-include` and `--test-coverage-exclude` flags, but no HTML reports. If your CLI uses `--experimental-vm-modules` for ESM loader hooks, combining it with coverage flags can produce incomplete results in some Node versions. Always pin your Node version in CI when relying on experimental flags.

```bash
node --experimental-vm-modules --experimental-test-coverage --test ./test/*.test.js
```

The `--test-coverage-exclude` flag is essential for CLI projects. You almost certainly want to exclude your `bin/` entry point wrapper and any test fixtures:

```bash
node --experimental-test-coverage \
  --test-coverage-exclude="bin/**" \
  --test-coverage-exclude="test/fixtures/**" \
  --test ./test/**/*.test.js
```

## c8: The V8 Coverage Wrapper

c8 wraps V8's built-in coverage engine but adds the reporting and configuration layer that the raw Node.js flags lack. It works with any test runner — Jest, Mocha, Vitest, tap, or the built-in runner.

```bash
npm install --save-dev c8
```

```bash
npx c8 node ./test/run.js
npx c8 mocha ./test/**/*.test.js
npx c8 vitest run
```

c8 reads V8's coverage data from the `NODE_V8_COVERAGE` directory and transforms it into reports. The critical advantage over Istanbul for CLI tools is that c8 does not instrument your source code. Istanbul rewrites your JavaScript with counter variables injected into every branch and statement. c8 lets V8 handle instrumentation natively, which means your CLI behaves identically under coverage as it does in production. This matters when your CLI does things like spawn child processes or manipulate `process.argv` — instrumented code can introduce subtle timing and behavior differences.

Configure c8 in your `package.json`:

```json
{
  "c8": {
    "include": ["src/**"],
    "exclude": ["test/**", "bin/**", "*.config.js"],
    "reporter": ["text", "lcov", "html"],
    "branches": 80,
    "lines": 90,
    "functions": 85,
    "statements": 90,
    "check-coverage": true
  }
}
```

The `check-coverage` option combined with thresholds turns c8 into a CI gate. If coverage drops below your thresholds, the process exits with a non-zero code and your pipeline fails.

## Istanbul and nyc

Istanbul is the original JavaScript coverage tool. nyc is its CLI interface. While c8 has largely replaced it for modern Node.js projects, nyc remains relevant when you need to support Node.js versions before V8 coverage was stable, or when your project uses CommonJS exclusively and you want the most battle-tested option.

```bash
npm install --save-dev nyc
npx nyc mocha ./test/**/*.test.js
```

nyc instruments your code by rewriting the AST. This means it can measure coverage on code that V8's native instrumentation sometimes misses — particularly dynamically evaluated code and certain `eval` patterns that CLI tools occasionally use for plugin systems.

Configure via `.nycrc.json`:

```json
{
  "include": ["src/**"],
  "exclude": ["test/**", "**/*.spec.js", "bin/**"],
  "reporter": ["text-summary", "lcov"],
  "branches": 80,
  "lines": 85,
  "check-coverage": true,
  "all": true
}
```

The `"all": true` setting is important for CLI tools. Without it, only files that are actually `require()`d during tests get reported. If your CLI has a `src/commands/export.js` that no test imports, it simply will not appear in the report. With `"all": true`, every file matching your `include` pattern shows up — even at 0% — so you immediately see what is untested.

## Branch vs Line Coverage

Line coverage tells you whether a line executed. Branch coverage tells you whether every conditional path was followed. For CLI tools, branch coverage is the metric that catches real bugs.

Consider a typical CLI pattern:

```javascript
if (options.output) {
  writeToFile(options.output, result);
} else {
  process.stdout.write(result);
}
```

Line coverage might show 100% if your tests always pass `--output`. Branch coverage will correctly report 50% because the `else` path never ran. CLI tools are full of these conditional paths — flag combinations, error handling for missing files, permission checks, TTY detection. Set your branch threshold at least 80%.

## LCOV Reports and CI Integration

All three tools can produce lcov reports, which are the standard format consumed by services like Codecov, Coveralls, and SonarCloud.

```bash
npx c8 --reporter=lcov npm test
# produces ./coverage/lcov.info
```

In GitHub Actions:

```yaml
- name: Run tests with coverage
  run: npx c8 --check-coverage --lines 90 --branches 80 npm test

- name: Upload coverage
  uses: codecov/codecov-action@v4
  with:
    files: ./coverage/lcov.info
```

The `--check-coverage` flag in the test step ensures the pipeline fails before the upload step even runs if thresholds are not met. This is a deliberate ordering — you want fast feedback on coverage regressions, not a green build with a Codecov comment showing a drop.

## Excluding Test Files and Fixtures

Every coverage tool supports exclusion patterns, but CLI projects have specific files that must be excluded to avoid inflating or distorting results:

- **`bin/` entry points** — these are thin wrappers that call into `src/`. Including them double-counts covered logic or, worse, shows them as uncovered because tests import `src/` directly.
- **Test fixtures** — sample files, mock configs, and expected-output snapshots are not application code.
- **Configuration files** — `jest.config.js`, `rollup.config.js`, etc.
- **Generated files** — if your CLI generates output files during tests, exclude the output directory.

## Choosing Your Tool

Use the **Node.js built-in** coverage when you want zero dependencies and only need a quick summary during local development. Use **c8** as the default choice for any CLI tool that runs in CI — it combines V8-native accuracy with proper reporting and threshold enforcement. Use **nyc** when you are maintaining a legacy CommonJS CLI or need the `"all": true` behavior to audit untested files across a large codebase.

For most new CLI tools published in 2025 and beyond, c8 with lcov reporting and branch thresholds set to 80% is the pragmatic baseline. It catches real gaps, integrates with every CI platform, and adds exactly one devDependency to your project.
