# timers/promises: Async setTimeout and setInterval in Node.js

Node.js 16 stabilized the `timers/promises` API, giving developers promise-based versions of `setTimeout`, `setInterval`, and `setImmediate`. Before this module existed, delaying async code meant wrapping callbacks in promises by hand or pulling in third-party sleep packages. Now a single import replaces all of that.

```js
import { setTimeout, setInterval } from 'timers/promises';
```

This article walks through every practical use of the API: awaitable delays, async iteration over intervals, cancellation with AbortController, replacing homegrown sleep utilities, and building debounce/throttle patterns on top of the primitives.

## Awaitable setTimeout

The promise-based `setTimeout` returns a promise that resolves after the specified delay in milliseconds. You can optionally pass a value that becomes the resolved result.

```js
import { setTimeout } from 'timers/promises';

const result = await setTimeout(2000, 'done');
console.log(result); // 'done' — printed after 2 seconds
```

Compare this to the classic callback approach:

```js
// Old way
await new Promise(resolve => globalThis.setTimeout(resolve, 2000));
```

The `timers/promises` version is shorter, avoids manual promise construction, and — critically — supports cancellation out of the box.

### Practical example: retry with backoff

```js
import { setTimeout } from 'timers/promises';

async function fetchWithRetry(url, retries = 3) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      if (attempt === retries) throw err;
      const delay = 1000 * 2 ** (attempt - 1);
      console.log(`Attempt ${attempt} failed. Retrying in ${delay}ms...`);
      await setTimeout(delay);
    }
  }
}
```

No wrapper functions, no utility libraries. The delay reads like plain English inside the loop.

## Async setInterval Iteration

The promise-based `setInterval` returns an async iterable. Each iteration yields after the specified interval, which makes it a natural fit for polling, heartbeats, and periodic tasks.

```js
import { setInterval } from 'timers/promises';

for await (const _ of setInterval(5000)) {
  const status = await checkServiceHealth();
  console.log(`Health: ${status}`);
  if (status === 'degraded') break;
}
```

The `for await...of` loop ticks every 5 seconds. Breaking out of the loop automatically cleans up the underlying timer. You can also pass a value argument, and each iteration will yield that value.

```js
for await (const ts of setInterval(1000, Date.now())) {
  console.log(`Started at ${ts}, now ${Date.now()}`);
}
```

Note that the value is evaluated once at call time and reused on every tick. If you need a fresh timestamp per tick, compute it inside the loop body.

## AbortController Cancellation

Both `setTimeout` and `setInterval` accept an `AbortSignal` through the options object. When the signal fires, the returned promise rejects with an `AbortError`, and the timer is cleaned up immediately.

### Cancelling a delay

```js
import { setTimeout } from 'timers/promises';

const ac = new AbortController();

// Cancel after 1 second
globalThis.setTimeout(() => ac.abort(), 1000);

try {
  await setTimeout(5000, undefined, { signal: ac.signal });
  console.log('This never runs');
} catch (err) {
  if (err.code === 'ABORT_ERR') {
    console.log('Timer was cancelled');
  }
}
```

### Cancelling an interval

```js
import { setInterval } from 'timers/promises';

const ac = new AbortController();

// Stop polling after 30 seconds
globalThis.setTimeout(() => ac.abort(), 30_000);

try {
  for await (const _ of setInterval(2000, undefined, { signal: ac.signal })) {
    console.log('Polling...');
  }
} catch (err) {
  if (err.code === 'ABORT_ERR') {
    console.log('Polling stopped');
  }
}
```

AbortController is the standard cancellation mechanism across the Node.js ecosystem — fetch, streams, and now timers all speak the same language. This means you can wire a single controller to cancel a fetch request and its associated retry delay at the same time.

## Replacing Sleep Utilities

Before `timers/promises`, almost every Node.js project had a `sleep` function somewhere:

```js
// utils/sleep.js — you can delete this now
const sleep = (ms) => new Promise(r => globalThis.setTimeout(r, ms));
module.exports = { sleep };
```

The built-in replacement is a drop-in substitute:

```js
import { setTimeout as sleep } from 'timers/promises';

await sleep(500);
```

Aliasing the import to `sleep` preserves readability while eliminating dead utility code. Libraries like `delay`, `p-sleep`, and `timers-ext` become unnecessary for this use case.

## Debounce and Throttle Patterns

The `timers/promises` API is not a direct replacement for debounce or throttle libraries, but it provides clean building blocks.

### Debounce with AbortController

Debouncing means resetting a timer every time an event fires and only executing after the events stop. AbortController makes the "reset" step trivial.

```js
import { setTimeout } from 'timers/promises';

function debounce(fn, ms) {
  let ac;
  return async (...args) => {
    ac?.abort();
    ac = new AbortController();
    try {
      await setTimeout(ms, undefined, { signal: ac.signal });
      return fn(...args);
    } catch (err) {
      if (err.code !== 'ABORT_ERR') throw err;
    }
  };
}

const save = debounce(async (data) => {
  await fs.promises.writeFile('state.json', JSON.stringify(data));
}, 300);
```

Each call aborts the previous pending timer. Only the last invocation within the 300ms window actually fires.

### Throttle with a flag

Throttling means executing at most once per interval. A simple boolean gate combined with `setTimeout` handles it.

```js
import { setTimeout } from 'timers/promises';

function throttle(fn, ms) {
  let throttled = false;
  return async (...args) => {
    if (throttled) return;
    throttled = true;
    try {
      return fn(...args);
    } finally {
      await setTimeout(ms);
      throttled = false;
    }
  };
}
```

The first call runs immediately. Subsequent calls within the interval window are dropped. After the delay, the gate reopens.

## setImmediate

The module also exports a promise-based `setImmediate` that resolves on the next iteration of the event loop. It is useful for yielding control during CPU-heavy synchronous work.

```js
import { setImmediate } from 'timers/promises';

async function processLargeArray(items) {
  for (let i = 0; i < items.length; i++) {
    processItem(items[i]);
    if (i % 1000 === 0) await setImmediate();
  }
}
```

This keeps the event loop responsive by periodically giving other callbacks a chance to execute.

## Summary

The `timers/promises` API eliminates an entire class of boilerplate from Node.js applications. `await setTimeout` replaces hand-rolled sleep functions. `for await...of setInterval` replaces recursive `setTimeout` chains for polling. `AbortController` provides a unified cancellation story that integrates with fetch, streams, and every other signal-aware API.

If you are still wrapping `setTimeout` in `new Promise`, or installing packages just to get an async delay, switch to the built-in. It ships with every Node.js version from 16 onward, has zero dependencies, and reads exactly the way async code should.
