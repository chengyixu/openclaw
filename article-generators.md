# Generator Functions in CLI Tools: Lazy Data Processing

Command-line tools process data that ranges from a handful of records to streams that never end. Loading everything into memory before acting on it is a pattern that breaks the moment your dataset outgrows available RAM. Generator functions solve this by producing values one at a time, on demand, keeping memory consumption flat regardless of how much data flows through your tool.

## The Core Mechanism: function* and yield

A generator function pauses its execution at each `yield` statement and resumes only when the consumer asks for the next value. This makes it fundamentally different from a regular function that runs to completion.

```javascript
function* range(start, end) {
  let current = start;
  while (current < end) {
    yield current;
    current++;
  }
}

for (const num of range(0, 1_000_000)) {
  if (num > 10) break; // only 11 iterations actually execute
}
```

The loop above never generates all one million numbers. It stops the moment `break` fires, and the generator is garbage-collected. This lazy evaluation is what makes generators invaluable in CLI tools where you want to start producing output immediately rather than waiting for an entire computation to finish.

Generators implement the iterator protocol. Calling `range(0, 5)` returns an object with a `next()` method. Each call to `next()` resumes execution until the next `yield`, returning `{ value, done }`. This protocol is what `for...of` loops consume under the hood.

## Async Generators and for-await-of

Real CLI tools rarely deal with synchronous data alone. They hit APIs, read from sockets, and query databases. Async generators extend the same lazy pattern into asynchronous territory.

```javascript
async function* fetchAllUsers(baseUrl) {
  let page = 1;
  let hasMore = true;

  while (hasMore) {
    const response = await fetch(`${baseUrl}/users?page=${page}&per_page=100`);
    const data = await response.json();

    for (const user of data.items) {
      yield user;
    }

    hasMore = data.items.length === 100;
    page++;
  }
}
```

The consumer drives the pace:

```javascript
for await (const user of fetchAllUsers('https://api.example.com')) {
  console.log(`${user.id}\t${user.name}`);
}
```

Each page is fetched only when the previous page's users have been consumed. If the consumer breaks early — say, after finding a specific user — no further API calls are made. This is paginated API consumption done right: no upfront knowledge of total pages required, no accumulation of all results in an array, and graceful early termination.

## Large File Processing Line by Line

Reading a multi-gigabyte log file into memory with `fs.readFileSync` will crash your CLI tool. An async generator that yields lines one at a time keeps memory usage proportional to a single line, not the entire file.

```javascript
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';

async function* readLines(filePath) {
  const rl = createInterface({
    input: createReadStream(filePath),
    crlfDelay: Infinity,
  });

  for await (const line of rl) {
    yield line;
  }
}
```

Building a CLI tool that filters logs becomes trivial:

```javascript
for await (const line of readLines('/var/log/app.log')) {
  if (line.includes('ERROR')) {
    process.stdout.write(line + '\n');
  }
}
```

This pattern composes naturally with other generators. You can chain a line-reading generator into a parsing generator into a filtering generator, each one pulling data through the pipeline only as fast as the final consumer needs it.

## Infinite Sequences

Some CLI tools monitor systems indefinitely. A health checker, a queue consumer, or a watch-mode file rebuilder all share the same shape: an infinite loop that yields events.

```javascript
async function* pollHealth(url, intervalMs) {
  while (true) {
    const start = Date.now();
    try {
      const res = await fetch(url);
      yield { status: res.status, latency: Date.now() - start, error: null };
    } catch (err) {
      yield { status: null, latency: Date.now() - start, error: err.message };
    }
    await new Promise(resolve => setTimeout(resolve, intervalMs));
  }
}
```

The generator never terminates on its own, but the consumer controls its lifetime. When the user presses Ctrl+C, the process exits and the generator is cleaned up. This is cleaner than managing `setInterval` callbacks and manual state tracking.

## Backpressure

Backpressure is the mechanism that prevents a fast producer from overwhelming a slow consumer. Generators handle this naturally because they are pull-based: the producer does nothing until the consumer calls `next()`.

Consider a CLI tool that reads rows from a database and writes them to a file. If the database query returns rows faster than the filesystem can write them, a push-based approach would buffer rows in memory until the process crashes. With a generator, each row is yielded only when the consumer is ready.

```javascript
async function* queryRows(db, sql) {
  const cursor = db.query(sql);
  while (await cursor.hasNext()) {
    yield await cursor.next();
  }
}

const output = fs.createWriteStream('export.csv');

for await (const row of queryRows(db, 'SELECT * FROM events')) {
  const line = formatCSV(row);
  if (!output.write(line)) {
    await new Promise(resolve => output.once('drain', resolve));
  }
}
```

The `drain` event pause is the backpressure valve. The generator does not fetch the next database row until the writable stream is ready, keeping memory usage bounded.

## Composition and Pipelines

Generators compose like Unix pipes. Each stage transforms data and yields results downstream.

```javascript
async function* parse(lines) {
  for await (const line of lines) {
    yield JSON.parse(line);
  }
}

async function* filter(records, predicate) {
  for await (const record of records) {
    if (predicate(record)) yield record;
  }
}

async function* take(source, n) {
  let count = 0;
  for await (const item of source) {
    yield item;
    if (++count >= n) return;
  }
}

const pipeline = take(
  filter(
    parse(readLines('data.jsonl')),
    r => r.level === 'error'
  ),
  50
);
```

This pipeline reads a JSONL file, parses each line, keeps only error records, and stops after 50 matches. At no point does more than one record exist in memory. The `take` generator's `return` statement triggers cleanup all the way back through the chain.

## When to Reach for Generators

Use generators in your CLI tools when the data source is large or unbounded, when you want to start producing output before all input is consumed, when composing multi-stage transformations, or when you need natural backpressure without manual buffering logic. They turn your tool from a batch processor into a streaming processor, and that distinction is what separates CLI tools that work on toy inputs from those that handle production workloads without flinching.
