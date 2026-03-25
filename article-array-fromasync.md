# Array.fromAsync: Convert Async Iterables to Arrays

ES2024 introduced `Array.fromAsync`, a built-in method that collects values from async iterables into a plain array. Before this addition, developers had to manually loop with `for-await-of` and push items one by one. That boilerplate is now a single function call.

## The Problem: Collecting Async Data Is Tedious

Async generators and async iterables appear everywhere — paginated API responses, streaming file readers, database cursors, real-time event feeds. Collecting their output into an array always looked like this:

```js
async function collectPages(apiIterator) {
  const results = [];
  for await (const page of apiIterator) {
    results.push(page);
  }
  return results;
}
```

Three lines of ceremony for something conceptually simple. `Array.from` handles synchronous iterables in one call, but it chokes on async ones because it cannot await intermediate values.

## Enter Array.fromAsync

`Array.fromAsync` mirrors the signature of `Array.from` but works with async iterables, promises, and mixtures of both:

```js
const data = await Array.fromAsync(asyncIterable);
```

It returns a promise that resolves to a new array containing every yielded value, fully awaited. The method accepts three arguments:

1. **items** — an async iterable, a sync iterable, or an array-like object.
2. **mapFn** (optional) — a mapping function applied to each element (can be async).
3. **thisArg** (optional) — the `this` value for the mapping function.

### Basic Usage with an Async Generator

```js
async function* fetchChunks(url) {
  const response = await fetch(url);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    yield decoder.decode(value, { stream: true });
  }
}

const chunks = await Array.fromAsync(fetchChunks('https://api.example.com/stream'));
console.log(chunks); // ['chunk1', 'chunk2', ...]
```

No intermediate array, no push, no manual loop.

### With a Mapping Function

The optional mapper transforms each value as it arrives. The mapper itself can be async:

```js
async function* ids() {
  yield 1;
  yield 2;
  yield 3;
}

const users = await Array.fromAsync(ids(), async (id) => {
  const res = await fetch(`https://api.example.com/users/${id}`);
  return res.json();
});

console.log(users); // [{ name: 'Alice' }, { name: 'Bob' }, { name: 'Carol' }]
```

Each ID is fetched sequentially — `Array.fromAsync` processes elements one at a time in order, which avoids overwhelming the target server.

## Head-to-Head: Array.fromAsync vs. for-await + push

| Aspect | `for-await` + `push` | `Array.fromAsync` |
|---|---|---|
| Lines of code | 4-5 | 1 |
| Mapping support | Manual inline logic | Built-in `mapFn` parameter |
| Early termination | `break` statement | Not supported (collects all) |
| Error handling | `try/catch` around loop | `try/catch` around await |
| Readability | Explicit but verbose | Declarative and concise |

Use `for-await-of` when you need early exit, conditional collection, or side effects on each iteration. Use `Array.fromAsync` when you want every value in an array with minimal code.

## Practical Example: Streaming CLI Data Collection

Consider a Node.js CLI that reads lines from stdin and collects them:

```js
import { createInterface } from 'node:readline';
import { stdin } from 'node:process';

const rl = createInterface({ input: stdin });

const lines = await Array.fromAsync(rl);
console.log(`Collected ${lines.length} lines`);
console.log(lines);
```

The readline interface is an async iterable. `Array.fromAsync` drains it completely when the input stream closes (Ctrl+D or pipe end). A pipeline like `cat access.log | node collect.js` captures every line into a single array for batch processing.

### Combining with Sync Iterables Containing Promises

`Array.fromAsync` also handles plain arrays of promises, behaving like a sequential `Promise.all`:

```js
const urls = [
  'https://api.example.com/a',
  'https://api.example.com/b',
  'https://api.example.com/c',
];

const responses = await Array.fromAsync(
  urls.map(u => fetch(u).then(r => r.json()))
);
```

Unlike `Promise.all`, this resolves each promise sequentially (left to right). Use `Promise.all` when you want concurrency; use `Array.fromAsync` when sequential resolution matters.

## Edge Cases and Gotchas

**Sync iterables are accepted.** If you pass a regular array, `Array.fromAsync` still works — it awaits each element, which is useful when elements are promises.

**Errors propagate.** If any yielded value's promise rejects or the async generator throws, the returned promise rejects. The iterator's `return()` method is called for cleanup.

**No parallel execution.** Elements are consumed one at a time. This is intentional — async iterables are sequential by design. If you need concurrency, collect promises first and use `Promise.all`.

## Browser and Runtime Support

`Array.fromAsync` is available in Chrome 121+, Firefox 123+, Safari 17.4+, Node.js 22+, and Deno 1.40+. For older environments, a polyfill is available via `core-js`.

## Summary

`Array.fromAsync` eliminates the most common boilerplate pattern in async JavaScript — the `for-await` collection loop. It is declarative, supports mapping, and handles async generators, async iterables, and promise arrays uniformly. For any scenario where you need every value from an async source in an array, it is now the right tool.
