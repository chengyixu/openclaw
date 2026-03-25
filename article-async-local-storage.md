# AsyncLocalStorage: Request-Scoped Context for CLI Pipelines

If you have ever threaded a `requestId`, logger instance, or configuration object through six layers of function calls just so the bottom-most function can stamp a log line, you already understand the problem AsyncLocalStorage solves. Node.js borrowed the concept from thread-local storage in languages like Java and C#, adapted it for the single-threaded-but-asynchronous reality of JavaScript, and shipped it as `node:async_hooks` starting in Node 16. This article explains what AsyncLocalStorage is, demonstrates how to use it to build request-scoped context in CLI pipelines, and covers the performance trade-offs you should understand before adopting it.

## What AsyncLocalStorage Actually Does

AsyncLocalStorage (ALS) is a class exported from the `node:async_hooks` module. It lets you create a storage container that automatically propagates through the asynchronous call chain without you passing it explicitly. When you call `asyncLocalStorage.run(store, callback)`, every function invoked inside that callback — and every `await`, `setTimeout`, `setImmediate`, or `Promise.then` that originates from it — can retrieve `store` by calling `asyncLocalStorage.getStore()`.

```js
import { AsyncLocalStorage } from "node:async_hooks";

const als = new AsyncLocalStorage();

als.run({ requestId: "abc-123" }, async () => {
  await someDeepFunction();
});

async function someDeepFunction() {
  const store = als.getStore();
  console.log(store.requestId); // "abc-123"
}
```

The runtime tracks the execution context internally through async resources. Every time Node creates a new asynchronous operation (a promise, a timer, a file-system call), it records which context was active at creation time and restores it when the callback fires. ALS piggybacks on this mechanism.

## Why CLI Pipelines Need This

CLI tools are not web servers, but they share the same structural problem. A typical CLI pipeline looks like this:

1. Parse arguments and load configuration.
2. Validate input files or API tokens.
3. Execute the core operation (build, deploy, lint, transform).
4. Report results, write output, log diagnostics.

Each stage calls utility functions that call other utility functions. The configuration object, the logger, the verbosity flag, and the execution ID all need to be available deep in the call stack. The classic solutions are global variables (fragile, untestable) or prop drilling (verbose, annoying). ALS gives you a third option: invisible, scoped, and safe.

## Creating Context for CLI Command Execution

Here is a practical pattern. Your CLI entry point creates a context store and wraps the entire command execution inside `als.run()`:

```js
import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";

export const context = new AsyncLocalStorage();

export function runCommand(commandFn, options) {
  const store = {
    executionId: randomUUID(),
    verbose: options.verbose ?? false,
    config: Object.freeze(options.config),
    startTime: Date.now(),
  };

  return context.run(store, () => commandFn());
}
```

Any module in your CLI can now import `context` and call `context.getStore()` to read the execution ID, check verbosity, or access configuration — no parameters required.

## Logging with Request IDs

Structured logging is where ALS shines brightest. Create a logger module that automatically stamps every message with the current execution context:

```js
import { context } from "./context.js";

function formatMessage(level, message) {
  const store = context.getStore();
  const id = store?.executionId ?? "no-context";
  const elapsed = store ? `${Date.now() - store.startTime}ms` : "?";
  return `[${level}] [${id}] [${elapsed}] ${message}`;
}

export const logger = {
  info: (msg) => console.log(formatMessage("INFO", msg)),
  warn: (msg) => console.warn(formatMessage("WARN", msg)),
  error: (msg) => console.error(formatMessage("ERROR", msg)),
  debug: (msg) => {
    const store = context.getStore();
    if (store?.verbose) {
      console.log(formatMessage("DEBUG", msg));
    }
  },
};
```

Now every log line includes the execution ID and elapsed time, and debug messages respect the verbosity flag — all without the logger accepting any parameters beyond the message string. When you run parallel operations (for example, processing multiple files concurrently with `Promise.all`), each branch of execution retains its own context, so log lines never get mixed up.

## Passing Config Without Prop Drilling

Configuration is the most common prop-drilling casualty. A CLI might load a `.toolrc` file, merge it with command-line flags, and produce a final config object. Without ALS, you either attach it to a global or pass it through every function signature.

With ALS, the config lives in the store:

```js
import { context } from "./context.js";

export function getConfig() {
  const store = context.getStore();
  if (!store) {
    throw new Error("getConfig() called outside of command context");
  }
  return store.config;
}
```

This pattern also makes testing straightforward. In your test suite, wrap each test case in `context.run()` with a mock config, and the code under test picks it up automatically:

```js
import { context } from "./context.js";
import { processFile } from "./processor.js";

test("processFile uses config.outputDir", async () => {
  const mockStore = {
    executionId: "test-1",
    verbose: false,
    config: { outputDir: "/tmp/test-output" },
    startTime: Date.now(),
  };

  await context.run(mockStore, async () => {
    const result = await processFile("input.txt");
    expect(result.path).toMatch(/\/tmp\/test-output/);
  });
});
```

Each test runs in its own isolated context. No global state to clean up, no dependency injection frameworks needed.

## Performance Considerations

ALS is not free. Every asynchronous operation incurs a small overhead because the runtime must track and propagate the context. Here is what you should know:

**The cost is real but small.** Benchmarks on Node 20 show roughly 2-8% overhead on highly asynchronous workloads compared to running without ALS enabled. For a CLI tool that runs for seconds or minutes, this is negligible. For a hot loop creating thousands of promises per second, you will notice it.

**Context propagation is automatic and unavoidable.** Once you call `als.run()`, every async resource created inside that scope carries the context. You cannot selectively opt out for performance-sensitive inner loops. If this matters, restructure your code so the hot path runs outside the ALS scope, or batch operations to reduce the number of async boundaries.

**Memory is scoped to the run.** The store object is garbage-collected when the run completes and all async operations spawned within it finish. You do not need to manually clean up. However, if you store large objects in the context and spawn long-lived async operations, those objects stay alive until the last operation completes.

**`getStore()` is fast.** Reading the current store is essentially a property lookup on the current async resource. It does not walk the call stack or perform any expensive operation. Call it freely.

**Use `enterWith()` sparingly.** ALS provides an `enterWith(store)` method that sets the store for the current execution context without creating a new scope. It is useful in specific scenarios (middleware patterns, stream transforms) but dangerous because it mutates the context for everything that follows in the current async chain. Prefer `run()` for clarity and safety.

## When to Reach for ALS

ALS is the right tool when you have cross-cutting concerns — logging, tracing, configuration, feature flags — that need to be available throughout an execution path without being passed explicitly. It is particularly valuable in CLI tools where you control the entire execution lifecycle and can cleanly wrap each command invocation in a single `run()` call.

It is the wrong tool when you need to pass data between specific functions as part of your business logic. Function parameters exist for a reason: they make data flow explicit. ALS should carry ambient context, not domain data.

For CLI pipelines, the combination of scoped execution context, automatic propagation through async boundaries, and clean testability makes AsyncLocalStorage one of the most underused features in the Node.js standard library. Start with a single `context.run()` at your entry point, add a context-aware logger, and you will never prop-drill a request ID again.
