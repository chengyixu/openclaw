# Node.js Built-in Test Runner: No More Jest or Vitest?

For years, testing in Node.js meant installing a third-party framework. Jest dominated the landscape, Vitest emerged as the faster alternative, and Mocha held on for the loyalists. But since Node.js 20, a fully stable built-in test runner ships with every installation. No `npm install`, no configuration files, no compatibility headaches. Just `node --test` and you're running tests.

The question is no longer whether Node.js has a test runner. The question is whether it's good enough to replace what you're already using.

## Getting Started with `node --test`

The built-in test runner requires zero setup. Create a file ending in `.test.js`, `.test.mjs`, or place files in a `test/` directory, and Node finds them automatically:

```bash
node --test
```

That single command discovers test files, runs them in isolated child processes, and reports results. No `jest.config.js`, no `vitest.config.ts`, no `npx` wrappers. It works because it's part of the runtime itself.

You can also target specific files or directories:

```bash
node --test ./tests/unit/
node --test ./src/utils.test.js
```

## Writing Tests: `describe`, `it`, and `test`

The API will feel immediately familiar if you've used any modern test framework:

```javascript
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

describe('UserService', () => {
  it('should create a user with valid email', () => {
    const user = createUser('alice@example.com');
    assert.equal(user.email, 'alice@example.com');
    assert.ok(user.id);
  });

  it('should reject invalid email', () => {
    assert.throws(() => createUser('not-an-email'), {
      message: /invalid email/i,
    });
  });
});
```

The `test` function works identically to `it` and can be used at the top level without `describe`:

```javascript
import test from 'node:test';
import assert from 'node:assert/strict';

test('array push increases length', () => {
  const arr = [];
  arr.push(1);
  assert.equal(arr.length, 1);
});
```

Subtests nest naturally using the test context:

```javascript
test('math operations', async (t) => {
  await t.test('addition', () => {
    assert.equal(2 + 3, 5);
  });

  await t.test('multiplication', () => {
    assert.equal(2 * 3, 6);
  });
});
```

## Assertions Without Extra Dependencies

Node.js ships `node:assert/strict` which covers the vast majority of testing needs. Unlike Jest's `expect` API, it uses function calls rather than chained matchers:

```javascript
import assert from 'node:assert/strict';

assert.equal(actual, expected);          // strict equality
assert.deepEqual(obj1, obj2);            // deep comparison
assert.ok(value);                        // truthiness
assert.throws(() => badFn(), /error/);   // exception testing
assert.rejects(asyncFn(), TypeError);    // async exception testing
assert.match(string, /pattern/);         // regex matching
```

It's less fluent than `expect(value).toBe(expected)`, but it's explicit and requires no learning curve if you've ever used assertions in any language.

## Mocking: Built Right In

The `node:test` module includes a mocking API that handles the most common scenarios -- spying on functions, replacing module exports, and faking timers:

```javascript
import { mock, test } from 'node:test';

test('mocking a function', () => {
  const fn = mock.fn(() => 42);

  assert.equal(fn(), 42);
  assert.equal(fn.mock.calls.length, 1);
});

test('mocking timers', () => {
  mock.timers.enable({ apis: ['setTimeout'] });

  let fired = false;
  setTimeout(() => { fired = true; }, 5000);

  mock.timers.tick(5000);
  assert.ok(fired);

  mock.timers.reset();
});
```

Method mocking on objects works through `mock.method`:

```javascript
test('mock object method', () => {
  const obj = { getValue: () => 'real' };
  mock.method(obj, 'getValue', () => 'mocked');

  assert.equal(obj.getValue(), 'mocked');
  assert.equal(obj.getValue.mock.calls.length, 1);
});
```

For module-level mocking, `mock.module` (stabilized in Node 22) allows you to replace entire module exports, similar to `jest.mock()`.

## Test Coverage

Run `node --test --experimental-test-coverage` and Node reports line, branch, and function coverage directly in the terminal. No Istanbul, no c8, no separate coverage tool:

```bash
node --test --experimental-test-coverage ./src/
```

The output shows uncovered line numbers for each file. You can set thresholds to fail the test run if coverage drops below a target:

```bash
node --test --experimental-test-coverage \
  --test-coverage-lines=80 \
  --test-coverage-branches=75 \
  --test-coverage-functions=80
```

The coverage feature uses V8's built-in coverage mechanism, meaning it's measuring actual execution paths rather than instrumenting source code. This makes it faster and more accurate than transpiler-based approaches.

## Watch Mode

During development, `--watch` reruns tests when files change:

```bash
node --test --watch ./src/
```

It monitors the test files and their imported dependencies. Change a source file, and only the affected tests rerun. It's not as feature-rich as Vitest's HMR-powered watch mode, but it handles the core workflow without any file-watcher dependency.

## Reporters

The default TAP-like output works fine for local development, but the test runner supports pluggable reporters for different environments:

```bash
node --test --test-reporter=spec          # human-readable grouped output
node --test --test-reporter=dot           # minimal dot output
node --test --test-reporter=tap           # TAP protocol
node --test --test-reporter=junit         # JUnit XML for CI systems
```

You can even pipe multiple reporters simultaneously -- one for terminal display, another for CI artifact generation:

```bash
node --test \
  --test-reporter=spec --test-reporter-destination=stdout \
  --test-reporter=junit --test-reporter-destination=results.xml
```

Custom reporters are just transform streams, so building one for your specific CI pipeline takes minimal effort.

## How It Compares to Jest and Vitest

**Speed.** The built-in runner starts faster because there's no framework to bootstrap. For small-to-medium projects, the difference is noticeable. Jest's startup overhead is well documented. Vitest mitigates this with Vite's transform pipeline, but still loads more than zero dependencies.

**Configuration.** Jest and Vitest support extensive configuration -- module name mapping, transform pipelines, setup files, custom environments. The built-in runner has almost no configuration surface. This is either a strength or a limitation depending on your project.

**Ecosystem.** Jest has snapshot testing, custom matchers via `jest-extended`, and integrations with every CI platform. Vitest adds first-class TypeScript and ESM support, UI mode, and benchmark testing. The built-in runner has none of these. You get the fundamentals.

**TypeScript.** With Node 22's `--experimental-strip-types` (stable in Node 23), you can run TypeScript tests directly with `node --test`. No `ts-jest`, no `vitest` transform config. Just write `.test.ts` files and run them. This is a significant advantage for TypeScript projects that want minimal tooling.

**Snapshot testing.** Node 22.3 introduced `assert.snapshot`, bringing snapshot testing to the built-in runner. It's basic compared to Jest's implementation, but it covers the primary use case of locking down output formats.

## When the Built-in Runner Is Enough

The built-in test runner covers the needs of most Node.js backend projects. If your tests involve calling functions, checking return values, mocking dependencies, and verifying async behavior, you likely don't need anything else. API servers, CLI tools, utility libraries, microservices -- these projects benefit from eliminating a test framework dependency entirely.

It becomes insufficient when you need browser environment simulation (jsdom), complex module mocking patterns, visual snapshot testing for UI components, or deep integration with frontend build tools. Those are scenarios where Jest and Vitest justify their weight.

## The Practical Takeaway

For new Node.js projects, start with the built-in test runner. You can always add Jest or Vitest later if you hit a wall. But many teams will find they never hit that wall, and they'll ship with one fewer dependency in `package.json`. That's not a small thing -- it's one fewer supply chain risk, one fewer breaking upgrade, and one fewer tool to learn.

The built-in test runner isn't trying to replace Jest. It's trying to make Jest unnecessary for the majority of use cases. And for backend Node.js development, it succeeds.
