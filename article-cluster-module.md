# Node.js cluster: Multi-Core CLI Tools for CPU-Bound Work

Most Node.js applications run on a single thread. For I/O-heavy web servers, that is usually fine. But when you build CLI tools that process thousands of files, crunch data, or transform images, a single core sits at 100% while the rest of your CPU idles. The built-in `cluster` module fixes this by letting you fork multiple worker processes that share the same entry point and communicate through IPC.

This article walks through building a practical multi-core CLI tool that processes files in parallel using `cluster.fork`, worker messaging, load distribution, and graceful restart logic.

## Why cluster Over worker_threads

Node.js offers two concurrency primitives: `worker_threads` and `cluster`. Worker threads share memory and suit fine-grained parallelism. The `cluster` module spawns full child processes, each with its own V8 isolate and event loop. For CLI tools doing CPU-bound file processing, `cluster` wins for three reasons: process isolation means a crash in one worker cannot corrupt another, each process gets its own memory ceiling, and the programming model maps naturally to "one worker per core."

## Forking Workers

The primary process detects it is the primary via `cluster.isPrimary` and forks one worker per CPU core:

```javascript
import cluster from "node:cluster";
import { availableParallelism } from "node:os";

if (cluster.isPrimary) {
  const numWorkers = availableParallelism();
  for (let i = 0; i < numWorkers; i++) {
    cluster.fork();
  }
} else {
  // Worker logic runs here
}
```

`availableParallelism()` (added in Node 19.4) returns the number of logical CPUs available, respecting container cgroup limits. On an 8-core machine, this forks 8 workers. Each worker is a full Node.js process running the same script file, but taking the `else` branch.

## Distributing Work

The primary process owns the task queue. When a worker comes online, it sends a file path to process. When the worker finishes, it asks for the next one. This pull-based model naturally balances load across workers of varying speed:

```javascript
if (cluster.isPrimary) {
  const files = getAllFiles(inputDir);
  let cursor = 0;
  const results = [];

  function sendNext(worker) {
    if (cursor < files.length) {
      worker.send({ type: "task", file: files[cursor++] });
    } else {
      worker.send({ type: "shutdown" });
    }
  }

  for (const id in cluster.workers) {
    const worker = cluster.workers[id];
    worker.on("message", (msg) => {
      if (msg.type === "ready" || msg.type === "done") {
        if (msg.result) results.push(msg.result);
        sendNext(worker);
      }
    });
  }
}
```

Workers announce readiness, receive a file path, process it, report the result, and get the next task. No worker sits idle while others are overloaded because each worker pulls work at its own pace.

## Worker Communication

Workers receive messages via `process.on("message")` and send results back with `process.send()`. Here is a worker that reads a file, runs a CPU-intensive transform, and returns the output:

```javascript
if (!cluster.isPrimary) {
  process.send({ type: "ready" });

  process.on("message", async (msg) => {
    if (msg.type === "shutdown") {
      process.exit(0);
    }

    if (msg.type === "task") {
      const content = await readFile(msg.file, "utf-8");
      const result = heavyTransform(content); // CPU-bound work
      await writeFile(msg.file.replace(/\.csv$/, ".out.csv"), result);
      process.send({ type: "done", result: { file: msg.file, rows: result.length } });
    }
  });
}
```

IPC messages are serialized as JSON, so you can pass objects, arrays, and primitives freely. Avoid sending large buffers through IPC; instead, write results to disk and pass the file path.

## Graceful Restart on Crash

Workers can crash. A segfault in a native addon, an out-of-memory kill, or an unhandled exception will take down a single worker. The primary process should detect this and fork a replacement:

```javascript
cluster.on("exit", (worker, code, signal) => {
  if (code !== 0 && !worker.exitedAfterDisconnect) {
    console.error(`Worker ${worker.process.pid} died (${signal || code}). Restarting.`);
    const replacement = cluster.fork();
    replacement.on("message", (msg) => {
      if (msg.type === "ready" || msg.type === "done") {
        if (msg.result) results.push(msg.result);
        sendNext(replacement);
      }
    });
  }
});
```

The check for `exitedAfterDisconnect` ensures we do not respawn workers that we intentionally shut down. The replacement worker joins the pool and immediately starts pulling tasks from the queue.

## Handling Signals

CLI tools need to respond to Ctrl+C cleanly. The primary process catches `SIGINT`, tells all workers to finish their current task, and exits:

```javascript
process.on("SIGINT", () => {
  console.log("\nShutting down gracefully...");
  for (const id in cluster.workers) {
    cluster.workers[id].send({ type: "shutdown" });
  }
  setTimeout(() => process.exit(1), 5000); // Force exit after 5s
});
```

Workers receiving the shutdown message finish their current file and call `process.exit(0)`. The primary waits for all workers to exit, then prints a summary.

## Practical CLI: Parallel CSV Transformer

Putting it all together, here is the skeleton of a CLI tool that transforms every CSV file in a directory using all available cores:

```javascript
#!/usr/bin/env node
import cluster from "node:cluster";
import { availableParallelism } from "node:os";
import { readFile, writeFile, readdir } from "node:fs/promises";
import { join } from "node:path";

const inputDir = process.argv[2] || ".";

if (cluster.isPrimary) {
  const files = (await readdir(inputDir))
    .filter((f) => f.endsWith(".csv"))
    .map((f) => join(inputDir, f));

  let cursor = 0;
  let completed = 0;
  const total = files.length;
  const numWorkers = Math.min(availableParallelism(), total);

  const sendNext = (worker) => {
    if (cursor < files.length) {
      worker.send({ type: "task", file: files[cursor++] });
    } else if (++completed >= total) {
      console.log(`Done. Processed ${total} files across ${numWorkers} workers.`);
      process.exit(0);
    }
  };

  for (let i = 0; i < numWorkers; i++) {
    const w = cluster.fork();
    w.on("message", () => sendNext(w));
  }
} else {
  process.send({ type: "ready" });
  process.on("message", async (msg) => {
    if (msg.type === "task") {
      const raw = await readFile(msg.file, "utf-8");
      const transformed = raw.toUpperCase(); // Replace with real transform
      await writeFile(msg.file.replace(".csv", ".out.csv"), transformed);
      process.send({ type: "done" });
    }
  });
}
```

On an 8-core machine processing 1,000 CSV files, this completes roughly 6-7x faster than a sequential loop. The speedup is not perfectly linear because of IPC overhead and disk contention, but for CPU-bound transforms the gains are substantial.

## Performance Considerations

Limit the worker count to `availableParallelism()`. More workers than cores causes context-switching overhead. For mixed I/O and CPU workloads, you might use fewer workers and let the event loop handle I/O concurrency within each worker.

Keep IPC messages small. Sending megabytes of data between primary and worker serializes and deserializes JSON on both ends. Pass file paths instead of file contents.

Monitor memory per worker. Each forked process duplicates the base memory footprint of your script. On memory-constrained environments, reduce the worker count or implement backpressure.

## When to Reach for cluster

Use `cluster` when your CLI tool does CPU-bound work that can be split into independent chunks: file transformation, image resizing, log parsing, code linting across a large codebase, or data validation. If your bottleneck is network or disk I/O, async patterns within a single process will serve you better.

The `cluster` module is stable, requires no dependencies, and ships with every Node.js installation. For CLI tools that need to chew through large datasets, it turns idle cores into throughput.
