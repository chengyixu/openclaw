# Node.js Streams: The Complete Guide for 2026

Node.js streams remain one of the most powerful and most misunderstood features in the runtime. They are the backbone of high-throughput I/O, memory-efficient file processing, and real-time data pipelines. Yet most developers still reach for `fs.readFileSync` or buffer entire HTTP responses into memory, paying for it with heap exhaustion under load.

This guide is comprehensive and current. It covers the full stream API as of Node.js 22/23, the `pipeline()` function you should be using instead of `.pipe()`, backpressure mechanics, Transform streams for data processing, streaming HTTP responses, and practical composition patterns you can use in production today.

---

## Why Streams Still Matter in 2026

Before diving into the API, it is worth understanding the core proposition.

When you load a 500 MB CSV file with `fs.readFileSync`, Node.js allocates 500 MB of heap memory before your code can do anything with the data. If you have 10 concurrent requests doing this, you need 5 GB of heap. When you stream the same file, your process holds only a few kilobytes in memory at any time — the current internal buffer chunk.

The same principle applies to HTTP responses, database cursors, log processing, video transcoding pipelines, and any workload where data is produced and consumed at different rates or in different sizes than the final output.

Streams also compose. You can chain a readable source through multiple transform steps and into a writable destination using a single `pipeline()` call, and Node.js handles all the flow control, error propagation, and cleanup automatically.

---

## The Four Stream Types

Node.js has four stream abstractions, all living in the `stream` module.

**Readable** — a source of data. Examples: `fs.createReadStream`, `http.IncomingMessage`, `process.stdin`.

**Writable** — a destination for data. Examples: `fs.createWriteStream`, `http.ServerResponse`, `process.stdout`.

**Duplex** — reads and writes independently. Example: `net.Socket`.

**Transform** — a duplex stream where the output is derived from the input. Examples: `zlib.createGzip`, `crypto.createCipheriv`, any custom parsing step.

All four inherit from `Stream`, which inherits from `EventEmitter`. The events you care about most: `data`, `end`, `finish`, `error`, `close`, and `drain`.

---

## Readable Streams in Depth

### Flowing vs Paused Mode

Every Readable stream starts in paused mode. Data accumulates in an internal buffer. The stream switches to flowing mode when you:

- Attach a `'data'` event listener
- Call `.resume()`
- Pipe the stream somewhere

In flowing mode, data is emitted as fast as the source produces it. If your consumer cannot keep up, you get backpressure problems (more on this later).

The modern, idiomatic way to consume a Readable is the async iterator:

```js
import { createReadStream } from 'fs';

async function processLines(filePath) {
  const stream = createReadStream(filePath, { encoding: 'utf8' });

  for await (const chunk of stream) {
    // Process each chunk
    process.stdout.write(chunk);
  }
}
```

For line-by-line processing, use the `readline` module:

```js
import { createReadStream } from 'fs';
import { createInterface } from 'readline';

async function processCSV(filePath) {
  const fileStream = createReadStream(filePath);
  const rl = createInterface({ input: fileStream, crlfDelay: Infinity });

  let lineCount = 0;
  for await (const line of rl) {
    lineCount++;
    const fields = line.split(',');
    // Process fields...
  }

  console.log(`Processed ${lineCount} lines`);
}
```

### Creating a Custom Readable

```js
import { Readable } from 'stream';

class RangeStream extends Readable {
  constructor(start, end, options = {}) {
    super({ ...options, objectMode: true });
    this.current = start;
    this.end = end;
  }

  _read() {
    if (this.current <= this.end) {
      this.push(this.current++);
    } else {
      this.push(null); // Signal end of stream
    }
  }
}

const range = new RangeStream(1, 1000000);
for await (const num of range) {
  if (num % 100000 === 0) console.log(num);
}
```

The `_read()` method is called by Node.js when the internal buffer falls below the `highWaterMark`. You should push data until the buffer is full (when `push()` returns `false`), then stop until `_read()` is called again. This is the backpressure signal for custom Readables.

### Readable.from()

For converting any async iterable into a Readable:

```js
import { Readable } from 'stream';

async function* generateRows() {
  for (let i = 0; i < 1000; i++) {
    yield { id: i, value: Math.random() };
    // Simulate async work
    if (i % 100 === 0) await new Promise(r => setTimeout(r, 10));
  }
}

const readable = Readable.from(generateRows(), { objectMode: true });
```

---

## Writable Streams in Depth

Writable streams accept data via `.write()` and signal completion with `.end()`.

### The drain Event and Backpressure

`.write()` returns `false` when the internal buffer is full (above `highWaterMark`). At this point you must stop writing and wait for the `'drain'` event before continuing.

```js
import { createWriteStream } from 'fs';

async function writeWithBackpressure(destination, dataSource) {
  const writable = createWriteStream(destination);

  for await (const chunk of dataSource) {
    const canContinue = writable.write(chunk);
    if (!canContinue) {
      // Buffer is full — wait for drain
      await new Promise(resolve => writable.once('drain', resolve));
    }
  }

  await new Promise((resolve, reject) => {
    writable.end();
    writable.on('finish', resolve);
    writable.on('error', reject);
  });
}
```

Ignoring backpressure is the most common stream bug. If you keep writing after `.write()` returns `false`, you buffer data in memory indefinitely and lose the entire benefit of streaming.

### Creating a Custom Writable

```js
import { Writable } from 'stream';

class BatchInsertStream extends Writable {
  constructor(db, batchSize = 100) {
    super({ objectMode: true });
    this.db = db;
    this.batchSize = batchSize;
    this.batch = [];
  }

  async _write(record, encoding, callback) {
    this.batch.push(record);

    if (this.batch.length >= this.batchSize) {
      try {
        await this.db.batchInsert(this.batch);
        this.batch = [];
        callback();
      } catch (err) {
        callback(err);
      }
    } else {
      callback();
    }
  }

  async _final(callback) {
    // Flush remaining records
    if (this.batch.length > 0) {
      try {
        await this.db.batchInsert(this.batch);
        callback();
      } catch (err) {
        callback(err);
      }
    } else {
      callback();
    }
  }
}
```

Always call `callback()` in `_write()`. Not calling it stalls the stream forever.

---

## Transform Streams

Transform streams are the processing middleware of stream pipelines. They receive input from a Readable, transform it, and emit output to a Writable.

### A CSV-to-JSON Transform

```js
import { Transform } from 'stream';

class CSVToJSON extends Transform {
  constructor(options = {}) {
    super({ ...options, readableObjectMode: true });
    this.headers = null;
    this.buffer = '';
    this.lineCount = 0;
  }

  _transform(chunk, encoding, callback) {
    this.buffer += chunk.toString();
    const lines = this.buffer.split('\n');

    // Keep the last (possibly incomplete) line in the buffer
    this.buffer = lines.pop();

    for (const line of lines) {
      if (!line.trim()) continue;

      if (this.lineCount === 0) {
        this.headers = line.split(',').map(h => h.trim());
      } else {
        const values = line.split(',');
        const record = {};
        this.headers.forEach((header, i) => {
          record[header] = values[i]?.trim() ?? null;
        });
        this.push(record);
      }
      this.lineCount++;
    }

    callback();
  }

  _flush(callback) {
    // Process any remaining buffer content
    if (this.buffer.trim()) {
      const values = this.buffer.split(',');
      const record = {};
      this.headers?.forEach((header, i) => {
        record[header] = values[i]?.trim() ?? null;
      });
      this.push(record);
    }
    callback();
  }
}
```

Usage:

```js
import { createReadStream, createWriteStream } from 'fs';
import { pipeline } from 'stream/promises';

await pipeline(
  createReadStream('data.csv'),
  new CSVToJSON(),
  new JSONLinesWriter('output.jsonl') // custom Writable
);
```

### Compression Transform

Node.js ships with zlib Transform streams:

```js
import { createReadStream, createWriteStream } from 'fs';
import { createGzip } from 'zlib';
import { pipeline } from 'stream/promises';

await pipeline(
  createReadStream('large-file.log'),
  createGzip({ level: 6 }),
  createWriteStream('large-file.log.gz')
);

console.log('Compression complete');
```

---

## pipeline() — The Right Way to Chain Streams

The old `.pipe()` method has a fatal flaw: errors in intermediate streams do not automatically destroy the entire pipeline. You get resource leaks, unclosed file handles, and hanging processes.

`pipeline()` from `stream/promises` fixes all of this:

```js
import { pipeline } from 'stream/promises';
import { createReadStream, createWriteStream } from 'fs';
import { createGunzip, createGzip } from 'zlib';

// Re-compress a file from gzip to gzip at higher level
async function recompress(input, output) {
  await pipeline(
    createReadStream(input),
    createGunzip(),
    createGzip({ level: 9 }),
    createWriteStream(output)
  );
}
```

If any stream in the pipeline emits an error, `pipeline()` will:
1. Destroy all other streams in the chain
2. Close all file handles
3. Reject the returned Promise with the error

This is what you want. Every stream pipeline in production code should use `pipeline()`.

### Pipeline with Async Generators

One of the most elegant patterns in modern Node.js is using async generators as transform steps inside `pipeline()`:

```js
import { pipeline } from 'stream/promises';
import { createReadStream, createWriteStream } from 'fs';
import { createInterface } from 'readline';

async function* parseCSV(source) {
  const rl = createInterface({ input: source, crlfDelay: Infinity });
  let headers = null;

  for await (const line of rl) {
    if (!headers) {
      headers = line.split(',').map(h => h.trim());
      continue;
    }
    const values = line.split(',');
    const record = Object.fromEntries(headers.map((h, i) => [h, values[i]?.trim()]));
    yield record;
  }
}

async function* filterActive(source) {
  for await (const record of source) {
    if (record.status === 'active') yield record;
  }
}

async function* toJSONLines(source) {
  for await (const record of source) {
    yield JSON.stringify(record) + '\n';
  }
}

// The complete pipeline — all streaming, minimal memory usage
await pipeline(
  createReadStream('users.csv'),
  parseCSV,
  filterActive,
  toJSONLines,
  createWriteStream('active-users.jsonl')
);
```

This approach is highly readable, fully typed with TypeScript generics, and composes without any class boilerplate.

---

## Backpressure: The Full Picture

Backpressure is the mechanism by which a slow consumer signals a fast producer to slow down. Understanding it prevents the two most common streaming bugs:

1. **Memory bloat** — producer ignores backpressure and buffers everything
2. **Deadlock** — consumer never drains, producer never resumes

Every Readable has a `highWaterMark` (default 16KB for byte streams, 16 objects for object-mode streams). When the internal read buffer exceeds this, `push()` returns `false` and the stream pauses.

Every Writable has a `highWaterMark` too. When `.write()` returns `false`, you must wait for `'drain'`.

`pipeline()` handles all of this automatically between streams. The complexity only surfaces when you build custom streams or manually pump data.

### Measuring Backpressure in Production

```js
import { EventEmitter } from 'events';

class MonitoredWritable extends Transform {
  constructor(inner, name) {
    super();
    this.inner = inner;
    this.name = name;
    this.drainCount = 0;
    this.writeCount = 0;
  }

  _transform(chunk, enc, cb) {
    this.writeCount++;
    const ok = this.inner.write(chunk);
    if (!ok) {
      this.drainCount++;
      this.inner.once('drain', cb);
    } else {
      cb();
    }
  }

  getStats() {
    return {
      name: this.name,
      writes: this.writeCount,
      drains: this.drainCount,
      backpressureRatio: this.drainCount / this.writeCount
    };
  }
}
```

A `backpressureRatio` above 0.1 (10% of writes triggering drain) indicates a consumer that cannot keep up with the producer.

---

## Streaming HTTP Responses

HTTP responses are streams. Treating them that way unlocks efficient proxying, real-time event streams, and large file downloads without buffering.

### Streaming a File Download

```js
import { createServer } from 'http';
import { createReadStream, stat } from 'fs';
import { promisify } from 'util';
import { pipeline } from 'stream/promises';

const statAsync = promisify(stat);

const server = createServer(async (req, res) => {
  if (req.url === '/download') {
    const filePath = './large-dataset.csv';

    try {
      const stats = await statAsync(filePath);

      res.writeHead(200, {
        'Content-Type': 'text/csv',
        'Content-Length': stats.size,
        'Content-Disposition': 'attachment; filename="dataset.csv"'
      });

      await pipeline(createReadStream(filePath), res);
    } catch (err) {
      res.writeHead(500);
      res.end('Error streaming file');
    }
  }
});

server.listen(3000);
```

### Server-Sent Events (Real-Time Streaming)

```js
import { createServer } from 'http';
import { Readable } from 'stream';

async function* generateEvents() {
  let id = 0;
  while (true) {
    await new Promise(r => setTimeout(r, 1000));
    yield `id: ${id++}\ndata: ${JSON.stringify({ timestamp: Date.now(), value: Math.random() })}\n\n`;
  }
}

const server = createServer(async (req, res) => {
  if (req.url === '/events') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*'
    });

    const events = Readable.from(generateEvents());

    req.on('close', () => events.destroy());

    try {
      for await (const event of events) {
        const ok = res.write(event);
        if (!ok) await new Promise(r => res.once('drain', r));
      }
    } catch (err) {
      // Client disconnected
    }
  }
});
```

### Proxying HTTP Streams

```js
import { createServer } from 'http';
import { request } from 'https';
import { pipeline } from 'stream/promises';

const server = createServer(async (req, res) => {
  // Proxy a large upstream response without buffering
  const upstream = await new Promise((resolve, reject) => {
    const upstreamReq = request('https://data.example.com/large-dataset', resolve);
    upstreamReq.on('error', reject);
    upstreamReq.end();
  });

  res.writeHead(upstream.statusCode, {
    'Content-Type': upstream.headers['content-type'],
    'Transfer-Encoding': 'chunked'
  });

  await pipeline(upstream, res);
});
```

---

## Stream Composition and Reuse

Complex pipelines benefit from being expressed as composable units. The `stream.compose()` function (Node.js 16.9+) creates a single Transform from a sequence of streams:

```js
import { compose } from 'stream';
import { createGzip } from 'zlib';

// Create a reusable "parse and compress" transform
const parseAndCompress = compose(
  new CSVToJSON(),
  new JSONLinesTransform(),
  createGzip()
);

// Use it in different pipelines
await pipeline(createReadStream('data1.csv'), parseAndCompress, createWriteStream('data1.jsonl.gz'));
```

For TypeScript users, wrapping pipelines in typed functions provides excellent type safety:

```typescript
import { pipeline } from 'stream/promises';
import { Readable, Writable, Transform } from 'stream';

async function streamTransform<T>(
  source: Readable,
  transforms: Transform[],
  destination: Writable
): Promise<void> {
  await pipeline(source, ...transforms, destination);
}
```

---

## Memory-Efficient File Processing: Real-World Patterns

### Processing a Multi-Gigabyte Log File

```js
import { createReadStream, createWriteStream } from 'fs';
import { createInterface } from 'readline';
import { pipeline } from 'stream/promises';
import { Transform } from 'stream';

class ErrorLogFilter extends Transform {
  constructor() {
    super({ readableObjectMode: true });
  }

  _transform(line, enc, cb) {
    if (line.includes('ERROR') || line.includes('FATAL')) {
      this.push(line + '\n');
    }
    cb();
  }
}

async function extractErrors(inputPath, outputPath) {
  const start = Date.now();
  let processed = 0;

  const lineStream = createInterface({
    input: createReadStream(inputPath),
    crlfDelay: Infinity
  });

  // Convert readline interface to a Readable stream
  const lineReadable = Readable.from(
    (async function* () {
      for await (const line of lineStream) {
        processed++;
        if (processed % 1000000 === 0) {
          console.log(`Processed ${processed.toLocaleString()} lines...`);
        }
        yield line;
      }
    })()
  );

  await pipeline(
    lineReadable,
    new ErrorLogFilter(),
    createWriteStream(outputPath)
  );

  console.log(`Done. ${processed.toLocaleString()} lines in ${Date.now() - start}ms`);
}
```

### Parallel Stream Processing

For CPU-bound transforms, worker threads + streams give you parallelism without blocking the event loop:

```js
import { Worker, isMainThread, parentPort, workerData } from 'worker_threads';
import { Transform } from 'stream';
import { cpus } from 'os';

class ParallelTransform extends Transform {
  constructor(workerScript, options = {}) {
    super({ objectMode: true, ...options });
    this.workerScript = workerScript;
    this.workers = Array.from({ length: cpus().length }, () =>
      new Worker(workerScript)
    );
    this.workerIndex = 0;
  }

  _transform(chunk, enc, callback) {
    const worker = this.workers[this.workerIndex % this.workers.length];
    this.workerIndex++;

    worker.postMessage(chunk);
    worker.once('message', (result) => {
      this.push(result);
      callback();
    });
  }

  _flush(callback) {
    this.workers.forEach(w => w.terminate());
    callback();
  }
}
```

---

## Error Handling and Cleanup

### Always Destroy Streams on Error

```js
import { pipeline } from 'stream/promises';

// Good — pipeline handles cleanup automatically
try {
  await pipeline(source, transform, destination);
} catch (err) {
  // All streams are already destroyed by pipeline()
  console.error('Pipeline failed:', err.message);
  throw err;
}

// Bad — manual .pipe() with no error handling
source.pipe(transform).pipe(destination); // Leaks on error!
```

### Abort Controller Integration

```js
import { pipeline } from 'stream/promises';
import { AbortController } from 'node:abort_controller';

const controller = new AbortController();

// Cancel the pipeline after 30 seconds
const timeout = setTimeout(() => controller.abort(), 30000);

try {
  await pipeline(source, transform, destination, { signal: controller.signal });
} catch (err) {
  if (err.code === 'ERR_STREAM_PREMATURE_CLOSE') {
    console.log('Pipeline cancelled by timeout');
  }
} finally {
  clearTimeout(timeout);
}
```

---

## Performance Tuning

### highWaterMark Tuning

The default `highWaterMark` of 16KB is conservative. For disk I/O, 64KB or 128KB often gives better throughput:

```js
const readStream = createReadStream('large.bin', { highWaterMark: 128 * 1024 });
const writeStream = createWriteStream('output.bin', { highWaterMark: 128 * 1024 });
```

For object-mode streams processing complex records, reducing `highWaterMark` to 16 or even 8 objects can improve responsiveness and reduce memory peaks.

### Benchmarking Stream Pipelines

```js
import { performance } from 'perf_hooks';

async function benchmarkPipeline(label, pipelineFn) {
  const startMem = process.memoryUsage().heapUsed;
  const startTime = performance.now();

  await pipelineFn();

  const duration = performance.now() - startTime;
  const peakMem = process.memoryUsage().heapUsed;

  console.log(`${label}:`);
  console.log(`  Time: ${duration.toFixed(0)}ms`);
  console.log(`  Memory delta: ${((peakMem - startMem) / 1024 / 1024).toFixed(1)} MB`);
}
```

---

## Quick Reference: Stream Events

| Event | Stream Type | When it fires |
|-------|-------------|---------------|
| `data` | Readable | Chunk available in flowing mode |
| `end` | Readable | No more data to read |
| `readable` | Readable | Data available in paused mode |
| `finish` | Writable | All data flushed to underlying system |
| `drain` | Writable | Buffer emptied, safe to write again |
| `error` | All | An error occurred |
| `close` | All | Stream and underlying resource closed |
| `pipe` | Writable | `.pipe()` called on this stream |
| `unpipe` | Writable | `.unpipe()` called |

---

## Summary

Node.js streams in 2026 are cleaner, safer, and more composable than ever. The key takeaways:

- Use `pipeline()` from `stream/promises` — never raw `.pipe()`
- Respect backpressure: stop writing when `.write()` returns `false`, wait for `drain`
- Async generators are the most readable way to write Transform logic
- `Readable.from()` converts any async iterable to a stream
- `stream.compose()` lets you package multi-step transforms as a single reusable unit
- Set `highWaterMark` appropriately for your data characteristics — the default is conservative
- Always handle errors: `pipeline()` does this for you, but document it in your code

The reward for mastering streams is applications that handle arbitrary data volumes with flat, predictable memory usage. For data-intensive Node.js services, that is often the difference between an app that scales and one that crashes under load.
