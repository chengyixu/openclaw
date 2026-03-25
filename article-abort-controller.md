# AbortController in CLI Tools: Cancellable Operations Done Right

Building CLI tools means dealing with long-running operations — network requests, file processing, database migrations. Users expect to hit Ctrl+C and have everything stop cleanly. No orphaned connections, no half-written files, no zombie processes. `AbortController` and `AbortSignal` give you exactly that, and they work beautifully beyond the browser.

## The Problem With Uncontrolled Cancellation

Consider a CLI tool that fetches data from multiple API endpoints sequentially:

```javascript
async function fetchAllReports(endpoints) {
  const results = [];
  for (const url of endpoints) {
    const res = await fetch(url);
    const data = await res.json();
    results.push(data);
  }
  return results;
}
```

When a user presses Ctrl+C during the third request, Node.js kills the process immediately. Any pending network connections hang open on the server side. If you were writing results to a file between fetches, you might end up with corrupt output. There is no graceful shutdown path here.

## AbortController Fundamentals

`AbortController` is a standard API available in Node.js since v15 (stable in v16+). It produces an `AbortSignal` that you pass into cancellable operations. When you call `controller.abort()`, every operation watching that signal gets notified.

```javascript
const controller = new AbortController();
const { signal } = controller;

// Pass signal to fetch
const res = await fetch('https://api.example.com/data', { signal });

// Somewhere else, cancel it
controller.abort();
```

The fetch call rejects with an `AbortError` when the signal fires. This is not a hack or a workaround — it is the designed cancellation mechanism.

## Wiring Up Ctrl+C

The first thing every CLI tool should do is connect `SIGINT` to an `AbortController`:

```javascript
const controller = new AbortController();
const { signal } = controller;

process.on('SIGINT', () => {
  controller.abort();
});
```

Now you can thread `signal` through your entire operation chain. Every function that does I/O accepts the signal, checks it, and exits cleanly when cancellation is requested.

```javascript
async function fetchAllReports(endpoints, signal) {
  const results = [];
  for (const url of endpoints) {
    signal.throwIfAborted(); // Check before starting each request
    const res = await fetch(url, { signal });
    const data = await res.json();
    results.push(data);
  }
  return results;
}
```

`signal.throwIfAborted()` is a synchronous check that throws immediately if the signal has already been aborted. Place it at the top of loops and before expensive operations to avoid starting work you will just throw away.

## Timeouts With AbortSignal.timeout()

Node.js 17.3+ provides `AbortSignal.timeout()`, which creates a signal that auto-aborts after a specified duration:

```javascript
// Auto-cancel after 10 seconds
const res = await fetch(url, {
  signal: AbortSignal.timeout(10_000),
});
```

This replaces the old pattern of wrapping fetch in a `setTimeout` + `Promise.race` combo. It is cleaner, and the signal propagates correctly through the entire request lifecycle including redirects.

## Composing Signals With AbortSignal.any()

Real CLI tools need to cancel on timeout OR user interrupt OR a parent operation finishing. `AbortSignal.any()` (Node.js 20+) merges multiple signals into one:

```javascript
const controller = new AbortController();
process.on('SIGINT', () => controller.abort());

const signal = AbortSignal.any([
  controller.signal,          // User cancellation
  AbortSignal.timeout(30_000) // 30-second timeout
]);

await fetchAllReports(endpoints, signal);
```

Whichever signal fires first wins. The composed signal aborts, and every operation using it gets cancelled. Before `AbortSignal.any()` existed, you had to wire this up manually with event listeners — it was brittle and easy to leak.

## Promise.race for Custom Cancellable Work

Not everything accepts an `AbortSignal` natively. For custom async work, combine the signal with `Promise.race`:

```javascript
function cancellableWork(signal) {
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(new DOMException('Aborted', 'AbortError'));
    signal.addEventListener('abort', onAbort, { once: true });

    // Simulate long work
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve('done');
    }, 5000);

    signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
  });
}
```

The key details: always remove your listener on normal completion to prevent leaks, and use `{ once: true }` as a safety net.

## Cleanup Patterns

Cancellation is not just about stopping work — it is about cleaning up. Use `try/finally` to guarantee cleanup runs:

```javascript
async function processWithTempFile(signal) {
  const tmpPath = path.join(os.tmpdir(), `cli-${Date.now()}.tmp`);
  await fs.writeFile(tmpPath, '');

  try {
    signal.throwIfAborted();
    await downloadToFile(url, tmpPath, signal);
    await processFile(tmpPath, signal);
  } finally {
    // Always clean up, whether cancelled or not
    await fs.unlink(tmpPath).catch(() => {});
  }
}
```

For child processes, listen to the signal and kill the subprocess:

```javascript
function runCommand(cmd, args, signal) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args);

    signal.addEventListener('abort', () => {
      child.kill('SIGTERM');
    }, { once: true });

    child.on('exit', (code) => {
      if (signal.aborted) reject(new DOMException('Aborted', 'AbortError'));
      else resolve(code);
    });
  });
}
```

## Putting It All Together

Here is a complete pattern for a CLI tool entry point:

```javascript
#!/usr/bin/env node
import { parseArgs } from 'node:util';

const controller = new AbortController();
process.on('SIGINT', () => {
  console.error('\nCancelling...');
  controller.abort();
});

const signal = AbortSignal.any([
  controller.signal,
  AbortSignal.timeout(60_000),
]);

try {
  await run(parsedArgs, signal);
} catch (err) {
  if (err.name === 'AbortError') {
    console.error('Operation cancelled.');
    process.exit(130); // Standard exit code for SIGINT
  }
  console.error(err.message);
  process.exit(1);
}
```

Exit code 130 is the Unix convention for processes terminated by SIGINT. Tools like `xargs` and shell pipelines depend on this to behave correctly.

## What to Remember

Thread `AbortSignal` through every async function that does I/O. Use `signal.throwIfAborted()` at loop boundaries. Compose signals with `AbortSignal.any()` instead of manual wiring. Clean up in `finally` blocks. Exit with code 130 on SIGINT.

AbortController turns chaotic process termination into structured, predictable cancellation. Your CLI users will never notice it working — and that is exactly the point.
