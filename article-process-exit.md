# process.exit() Considered Harmful: Graceful CLI Shutdown Patterns

When building Node.js CLI tools, it's tempting to reach for `process.exit()` whenever something goes wrong. A failed validation? `process.exit(1)`. User hits Ctrl+C? `process.exit(0)`. Job done? `process.exit(0)`. It works, it's simple, and it's everywhere in tutorial code.

But `process.exit()` is a sledgehammer. It terminates the process immediately, and "immediately" means before a lot of important things have finished. If you're building anything beyond a toy script, you need to understand why it's problematic and what to use instead.

## The Problem with process.exit()

When you call `process.exit()`, Node.js performs a hard shutdown. The event loop stops. Pending callbacks are abandoned. And critically, **stdout and stderr may not have finished flushing**.

Consider this:

```js
console.log("Writing results to output.json...");
fs.writeFileSync("output.json", JSON.stringify(results));
console.log("Done! Wrote " + results.length + " entries.");
process.exit(0);
```

This looks fine. But `console.log` writes to stdout, and stdout is asynchronous when piped. If your CLI's output is being piped to another program or redirected to a file, that final "Done!" message may be silently lost. The process dies before the kernel buffer flushes.

This isn't hypothetical. It's a well-documented issue that has bitten major CLI tools. The Node.js docs themselves warn: "calling `process.exit()` will force the process to exit as quickly as possible even if there are still asynchronous operations pending that have not yet completed fully, including I/O operations to `process.stdout` and `process.stderr`."

Beyond stdout, `process.exit()` skips:

- Open file handle cleanup
- Database connection teardown
- Temporary file removal
- IPC messages to parent processes
- `beforeExit` event listeners (they simply never fire)

The `exit` event does fire, but its handlers must be **synchronous only** — you cannot perform async cleanup there.

## Pattern 1: process.exitCode

The simplest replacement is `process.exitCode`. Instead of forcing a shutdown, you set the desired exit code and let Node.js terminate naturally when the event loop drains:

```js
if (validationFailed) {
  console.error("Validation failed: missing required field 'name'");
  process.exitCode = 1;
  return;
}
```

Node.js will exit with code 1 once all pending I/O completes. Stdout flushes. Stderr flushes. File writes finish. The process exits cleanly with the code you specified.

This is the pattern the Node.js documentation recommends. It respects the event loop instead of killing it.

## Pattern 2: Signal Handlers for Ctrl+C and SIGTERM

CLI tools need to handle interruption gracefully. When a user presses Ctrl+C, Node.js receives `SIGINT`. When a container orchestrator stops your process, it sends `SIGTERM`. The default behavior terminates the process — but if you have cleanup to do, you need to intercept these signals:

```js
let isShuttingDown = false;

async function shutdown(signal) {
  if (isShuttingDown) return; // prevent double-shutdown
  isShuttingDown = true;

  console.error(`\nReceived ${signal}. Cleaning up...`);

  try {
    await db.close();
    await fs.promises.unlink(tempFile);
    await logger.flush();
  } catch (err) {
    console.error("Cleanup error:", err.message);
  }

  process.exitCode = signal === "SIGINT" ? 130 : 143;
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
```

The `isShuttingDown` guard is essential. Users often press Ctrl+C multiple times when impatient, and running cleanup logic concurrently with itself causes corruption. Exit codes 130 and 143 follow Unix convention (128 + signal number).

## Pattern 3: Async Cleanup with a Shutdown Controller

For more complex CLIs — those with multiple subsystems that each need teardown — a centralized shutdown controller keeps things organized:

```js
class ShutdownController {
  #cleanupTasks = [];

  register(name, fn) {
    this.#cleanupTasks.push({ name, fn });
  }

  async execute() {
    for (const task of this.#cleanupTasks.reverse()) {
      try {
        await Promise.race([
          task.fn(),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error("timeout")), 5000)
          ),
        ]);
      } catch (err) {
        console.error(`Cleanup "${task.name}" failed: ${err.message}`);
      }
    }
  }
}

const shutdown = new ShutdownController();
shutdown.register("database", () => db.close());
shutdown.register("temp-files", () => fs.promises.rm(tmpDir, { recursive: true }));
shutdown.register("metrics", () => metrics.flush());
```

Tasks run in reverse registration order (last registered, first cleaned up — matching the intuition that later subsystems depend on earlier ones). Each task gets a 5-second timeout so a hung connection doesn't block shutdown forever.

## Pattern 4: AbortController for Cancellable Operations

Modern Node.js (v16+) provides `AbortController`, which integrates with fetch, fs operations, timers, and streams. It's the cleanest way to propagate cancellation through your application:

```js
const controller = new AbortController();
const { signal } = controller;

process.on("SIGINT", () => controller.abort());

try {
  const response = await fetch(url, { signal });
  const data = await response.json();

  await fs.promises.writeFile("output.json", JSON.stringify(data), { signal });

  const timer = setTimeout(() => pollAgain(), 30000);
  signal.addEventListener("abort", () => clearTimeout(timer));
} catch (err) {
  if (err.name === "AbortError") {
    console.error("Operation cancelled.");
    process.exitCode = 130;
  } else {
    throw err;
  }
}
```

The `AbortController` pattern shines because cancellation propagates automatically. You don't need to check `isShuttingDown` flags in every function — you pass the signal, and APIs that support it will throw `AbortError` when cancelled.

You can also create child controllers for scoped cancellation:

```js
function withTimeout(parentSignal, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  parentSignal?.addEventListener("abort", () => controller.abort());
  return { signal: controller.signal, clear: () => clearTimeout(timer) };
}
```

## Putting It All Together

A production-grade CLI entry point combines all these patterns:

```js
const ac = new AbortController();
const shutdown = new ShutdownController();

process.on("SIGINT", () => ac.abort());
process.on("SIGTERM", () => ac.abort());

ac.signal.addEventListener("abort", async () => {
  await shutdown.execute();
  process.exitCode = 130;
});

async function main() {
  const db = await connectDB();
  shutdown.register("db", () => db.close());

  try {
    await run(ac.signal);
  } catch (err) {
    if (err.name !== "AbortError") {
      console.error(err);
      process.exitCode = 1;
    }
  }
}

main();
```

No `process.exit()`. The process terminates when the event loop is empty, after all cleanup has run, after all buffers have flushed. Every subsystem gets a chance to shut down. Piped output is never lost.

## When process.exit() Is Actually Fine

There is one legitimate use: when the event loop is stuck and the process won't terminate on its own. This happens with leaked timers, unclosed sockets, or third-party libraries that hold references. In that case, call `process.exit()` as a last resort after your cleanup has completed — not instead of cleanup.

```js
await shutdown.execute();
process.exitCode = 0;
setTimeout(() => process.exit(), 1000).unref(); // force exit if event loop hangs
```

The `.unref()` ensures the timeout itself doesn't keep the process alive if the event loop does drain naturally.

Stop killing your processes. Let them die with dignity.
