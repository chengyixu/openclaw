# Node.js assert: Built-in Testing Without Frameworks

Most Node.js developers reach for Jest, Mocha, or Vitest the moment they need to write tests. But Node.js ships with a perfectly capable `assert` module that has been part of the standard library since the very beginning. Combined with the built-in test runner introduced in Node.js 18, you can write comprehensive test suites without installing a single dependency.

This article walks through the most useful assertion methods, shows practical patterns, and helps you decide when the built-in tools are enough versus when a framework earns its place in your `package.json`.

## The assert Module at a Glance

The `assert` module provides a set of functions that throw `AssertionError` when a condition is not met. Import it like any other core module:

```js
const assert = require('node:assert');
// or
const assert = require('node:assert/strict');
```

That second import matters. The `assert/strict` variant makes every method use strict comparison by default, which eliminates an entire class of bugs caused by type coercion. Unless you have a specific reason to allow loose comparison, always use the strict variant.

## assert.strictEqual — The Workhorse

`assert.strictEqual(actual, expected)` compares two values using `Object.is()` semantics. It is the equivalent of `===` with correct handling of `NaN` and signed zeros.

```js
const { strictEqual } = require('node:assert/strict');

strictEqual(1 + 1, 2);              // passes
strictEqual('hello', 'hello');       // passes
strictEqual(NaN, NaN);              // passes (Object.is handles this)
strictEqual(1, '1');                // throws AssertionError
```

This is the assertion you will use 80% of the time. Primitives, return values, string outputs, status codes — if you are comparing two scalar values, `strictEqual` is the right tool.

There is also `assert.notStrictEqual` for verifying that two values are different, which is useful for checking that a function does not return a sentinel value like `null` or `undefined`.

## assert.deepStrictEqual — Comparing Objects and Arrays

Scalar comparison falls apart the moment you need to compare objects or arrays, because `===` checks reference identity, not structural equality. That is where `deepStrictEqual` comes in.

```js
const { deepStrictEqual } = require('node:assert/strict');

deepStrictEqual(
  { name: 'Ada', scores: [98, 95, 100] },
  { name: 'Ada', scores: [98, 95, 100] }
); // passes

deepStrictEqual([1, 2, 3], [1, 2, '3']); // throws — strict type checking

deepStrictEqual(
  new Map([['a', 1]]),
  new Map([['a', 1]])
); // passes — works with Maps, Sets, typed arrays, etc.
```

The "deep" part means it recurses into nested structures. The "strict" part means it uses `Object.is()` for leaf values and checks prototype chains. This catches subtle bugs that loose comparison misses, such as an object with a `toString` method being compared to a plain string.

`assert.notDeepStrictEqual` exists for the inverse case.

## assert.throws — Testing Synchronous Errors

Good tests verify failure paths, not just happy paths. `assert.throws` confirms that a function throws when it should.

```js
const { throws } = require('node:assert/strict');

throws(
  () => JSON.parse('not valid json'),
  SyntaxError
);

throws(
  () => { throw new TypeError('bad input'); },
  { name: 'TypeError', message: 'bad input' }
);

throws(
  () => { throw new Error('code: 42'); },
  /code: 42/
);
```

The second argument accepts an error constructor, a validation object, or a regular expression. The validation object form is particularly powerful because you can match against any combination of `name`, `message`, and `code` properties without writing a custom validator.

For functions that should not throw, use `assert.doesNotThrow`, though in practice simply calling the function without a try/catch serves the same purpose.

## assert.rejects — Testing Async Errors

Modern Node.js code is heavily asynchronous. `assert.rejects` is the async counterpart to `assert.throws`. It accepts a promise or an async function and verifies that it rejects.

```js
const { rejects } = require('node:assert/strict');

await rejects(
  async () => {
    const res = await fetch('https://api.example.com/missing');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  },
  { message: /HTTP 404/ }
);

await rejects(
  Promise.reject(new RangeError('out of bounds')),
  RangeError
);
```

Note the `await` before `rejects`. This is critical. Without it, the rejection is not caught and your test will pass even if the assertion fails, because the returned promise is never awaited. This is the single most common mistake developers make with `assert.rejects`.

The complementary method `assert.doesNotReject` verifies that a promise resolves successfully.

## assert.match — Pattern Matching on Strings

When you need to verify that a string contains a pattern without checking its exact value, `assert.match` accepts a regular expression.

```js
const { match } = require('node:assert/strict');

const log = '[2026-03-20T10:30:00Z] INFO: server started on port 3000';

match(log, /INFO: server started/);
match(log, /port \d+/);
```

This is cleaner than extracting a substring and using `strictEqual`, and it reads naturally in test output. The inverse, `assert.doesNotMatch`, confirms that a string does not match a pattern.

## Pairing assert with the Built-in Test Runner

Starting with Node.js 18, you can use `node --test` to discover and run test files without any framework:

```js
const { describe, it } = require('node:test');
const { strictEqual, deepStrictEqual, rejects } = require('node:assert/strict');

describe('UserService', () => {
  it('hashes passwords to 64 characters', () => {
    const hash = hashPassword('secret');
    strictEqual(hash.length, 64);
  });

  it('returns user object with expected shape', async () => {
    const user = await getUser(1);
    deepStrictEqual(Object.keys(user).sort(), ['email', 'id', 'name']);
  });

  it('rejects invalid IDs', async () => {
    await rejects(() => getUser(-1), { message: /invalid id/i });
  });
});
```

Run with `node --test` and you get TAP output, watch mode with `--watch`, and even code coverage with `--experimental-test-coverage`. Zero dependencies.

## When Built-in assert Is Enough

The built-in assert module covers the vast majority of testing needs for libraries, CLI tools, API services, and utility modules. If your tests are primarily about verifying inputs, outputs, and error conditions, you do not need a framework.

It works especially well for open-source packages where minimizing dependencies is a virtue, for small-to-medium services where test infrastructure should not outweigh the application code, and for CI pipelines where fewer dependencies mean faster installs and fewer supply-chain risks.

## When You Need a Framework

Reach for a framework when you need advanced mocking with automatic module interception, snapshot testing for large or frequently changing outputs, parallel test execution with fine-grained isolation, or a rich plugin ecosystem for specific domains like React component testing.

Jest and Vitest earn their place in large frontend applications and monorepos where these capabilities save significant development time. But for everything else, start with `node:assert` and `node:test`. You can always add a framework later — you cannot as easily remove one.

## Conclusion

The Node.js `assert` module is not a toy. With `strictEqual` for primitives, `deepStrictEqual` for structures, `throws` and `rejects` for error paths, and `match` for pattern validation, it covers the assertions that make up the vast majority of real-world tests. Paired with the built-in test runner, it delivers a complete, zero-dependency testing solution that ships with every Node.js installation. Before adding another dev dependency, give the standard library a chance.
