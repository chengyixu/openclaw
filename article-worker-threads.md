# worker_threads: CPU-Intensive Tasks in CLI Tools Without Blocking

Node.js runs JavaScript on a single thread. That design works brilliantly for I/O-heavy servers, but the moment your CLI tool needs to hash 10,000 files, compress images, or parse massive CSV dumps, that single thread becomes a bottleneck. The event loop freezes. Spinners stop spinning. Users stare at an unresponsive terminal.

The `worker_threads` module, stable since Node 12, solves this without spawning separate processes. It gives you actual OS-level threads that share memory with the main thread, making it the right tool for CPU-bound work inside CLI applications.

## Why Worker Threads Instead of Just "Being Async"

A common misconception: "Node is non-blocking, so CPU work shouldn't be a problem." That only applies to I/O. When your code runs a tight `for` loop computing SHA-256 hashes, nothing else executes until that loop finishes. `setTimeout`, `setInterval`, readline prompts, progress bars -- all frozen.

`child_process.fork()` has been the traditional escape hatch. It works, but each forked process carries a full V8 instance, its own memory space, and communicates via serialized IPC messages. For a CLI tool that needs to spin up multiple parallel workers, that overhead adds up fast.

Worker threads share the same process, can share memory via `SharedArrayBuffer`, and transfer objects without serialization using the transfer list. Lower overhead, faster communication, smaller memory footprint.

## Basic Setup

A worker thread needs two things: a main script that creates the worker, and the worker code itself. They can live in the same file.

```javascript
// hash-worker.js
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const crypto = require('crypto');

if (isMainThread) {
  // This is the main thread
  const worker = new Worker(__filename, {
    workerData: { filePath: './big-file.bin' }
  });

  worker.on('message', (hash) => {
    console.log(`Hash: ${hash}`);
  });

  worker.on('error', (err) => {
    console.error('Worker failed:', err);
  });

  worker.on('exit', (code) => {
    if (code !== 0) console.error(`Worker exited with code ${code}`);
  });
} else {
  // This is the worker thread
  const fs = require('fs');
  const content = fs.readFileSync(workerData.filePath);
  const hash = crypto.createHash('sha256').update(content).digest('hex');
  parentPort.postMessage(hash);
}
```

The `isMainThread` check lets you keep everything in one file. `workerData` passes initial data to the worker -- it gets structurally cloned, so you can send objects, arrays, and typed arrays. The worker sends results back via `parentPort.postMessage()`.

## Transferring Data Efficiently

By default, `postMessage` clones data. For large buffers, that means copying potentially hundreds of megabytes. The transfer list avoids this by moving ownership of the buffer to the receiving thread, leaving the sender with a zero-length, unusable buffer.

```javascript
// Main thread
const buffer = new ArrayBuffer(1024 * 1024 * 100); // 100MB
worker.postMessage({ data: buffer }, [buffer]);
// buffer.byteLength is now 0 -- ownership transferred

// Worker thread
parentPort.on('message', ({ data }) => {
  // data is the full 100MB buffer, no copy made
  const result = processData(data);
  parentPort.postMessage({ result }, [result]);
});
```

This is a zero-copy operation. The buffer physically stays in the same memory location; only the pointer moves between threads.

## SharedArrayBuffer: True Shared Memory

When multiple workers need to read from (or write to) the same data, `SharedArrayBuffer` lets them access identical memory without any transfer or copy.

```javascript
// Main thread
const shared = new SharedArrayBuffer(4);
const counter = new Int32Array(shared);

const workers = [];
for (let i = 0; i < 4; i++) {
  const w = new Worker('./counter-worker.js', { workerData: { shared } });
  workers.push(w);
}

// counter-worker.js
const { workerData } = require('worker_threads');
const counter = new Int32Array(workerData.shared);
Atomics.add(counter, 0, 1); // Thread-safe increment
```

`Atomics` provides the synchronization primitives -- `add`, `compareExchange`, `wait`, `notify` -- that prevent race conditions. Without `Atomics`, two threads incrementing the same integer will produce wrong results, just like in C or Java.

## The Worker Pool Pattern

Creating a new worker per task is wasteful. Workers take time to initialize -- V8 must compile the worker script, set up the thread context, and allocate memory. A pool reuses workers across tasks.

```javascript
const { Worker } = require('worker_threads');
const os = require('os');

class WorkerPool {
  constructor(workerPath, poolSize = os.cpus().length) {
    this.tasks = [];
    this.workers = [];
    this.freeWorkers = [];

    for (let i = 0; i < poolSize; i++) {
      const worker = new Worker(workerPath);
      worker.on('message', (result) => {
        worker._resolve(result);
        this.freeWorkers.push(worker);
        this._next();
      });
      worker.on('error', (err) => {
        worker._reject(err);
        this.freeWorkers.push(worker);
        this._next();
      });
      this.freeWorkers.push(worker);
      this.workers.push(worker);
    }
  }

  run(taskData) {
    return new Promise((resolve, reject) => {
      this.tasks.push({ taskData, resolve, reject });
      this._next();
    });
  }

  _next() {
    if (this.tasks.length === 0 || this.freeWorkers.length === 0) return;
    const worker = this.freeWorkers.pop();
    const { taskData, resolve, reject } = this.tasks.shift();
    worker._resolve = resolve;
    worker._reject = reject;
    worker.postMessage(taskData);
  }

  destroy() {
    for (const worker of this.workers) worker.terminate();
  }
}
```

Use it like this:

```javascript
const pool = new WorkerPool('./hash-worker.js');
const hashes = await Promise.all(
  filePaths.map(fp => pool.run(fp))
);
pool.destroy();
```

The pool creates one worker per CPU core. Tasks queue up and get dispatched to free workers automatically. This is the pattern you want in any CLI tool that processes batches of files.

## Real Use Case: Parallel File Hashing

Here is a complete CLI tool that hashes every file in a directory using pooled workers.

```javascript
#!/usr/bin/env node
// file-hasher.js
const { Worker, isMainThread, parentPort } = require('worker_threads');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

if (!isMainThread) {
  parentPort.on('message', (filePath) => {
    const content = fs.readFileSync(filePath);
    const hash = crypto.createHash('sha256').update(content).digest('hex');
    parentPort.postMessage({ filePath, hash });
  });
} else {
  const dir = process.argv[2] || '.';
  const files = fs.readdirSync(dir)
    .map(f => path.join(dir, f))
    .filter(f => fs.statSync(f).isFile());

  const pool = new WorkerPool(__filename);

  (async () => {
    const start = Date.now();
    const results = await Promise.all(files.map(f => pool.run(f)));
    const elapsed = Date.now() - start;

    for (const { filePath, hash } of results) {
      console.log(`${hash}  ${filePath}`);
    }
    console.log(`\nHashed ${files.length} files in ${elapsed}ms`);
    pool.destroy();
  })();
}
```

On a directory with 5,000 files, this runs roughly 4x faster than the single-threaded version on a 4-core machine. The speedup scales linearly with core count for pure CPU work.

## worker_threads vs child_process.fork

| Aspect | worker_threads | child_process.fork |
|---|---|---|
| Memory overhead | Low (shared V8 isolate) | High (full V8 per process) |
| Communication | postMessage + SharedArrayBuffer | JSON-serialized IPC |
| Startup time | ~5ms | ~30-50ms |
| Shared memory | Yes (SharedArrayBuffer) | No |
| Crash isolation | Thread crash can affect process | Process crash is isolated |
| Use case | CPU-bound computation | Untrusted code, full isolation |

Use `fork` when you need crash isolation or are running untrusted code. Use `worker_threads` for everything else -- it is faster, lighter, and the shared memory capabilities make it vastly superior for data-heavy CLI tools.

## Key Takeaways

Worker threads turn Node.js CLI tools from single-threaded bottlenecks into multi-core machines. The worker pool pattern gives you a reusable foundation. Transferable objects and `SharedArrayBuffer` eliminate the serialization tax that makes `child_process.fork` sluggish for large data. For any CLI tool that touches CPU-intensive work -- hashing, compression, parsing, image processing -- `worker_threads` is the module to reach for.
