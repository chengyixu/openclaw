# Iterator Helpers: map, filter, take on Any Iterable in Node.js

The TC39 Iterator Helpers proposal has reached Stage 4 and landed in Node.js, bringing built-in lazy transformation methods directly onto iterators. If you have ever converted a generator to an array just to call `.map()` or `.filter()`, that era is over. You can now chain `.map()`, `.filter()`, `.take()`, `.drop()`, `.flatMap()`, `.reduce()`, `.toArray()`, `.forEach()`, `.some()`, `.every()`, and `.find()` on any iterator — without allocating intermediate arrays.

## Why This Matters

JavaScript developers have relied on arrays as the universal data-processing primitive for years. Need to transform a stream of values? Collect them into an array first, then chain `.map().filter().slice()`. That pattern works, but it forces every intermediate step to allocate a full array in memory. For ten items, nobody notices. For ten million rows from a database cursor, a file reader, or an infinite generator, the cost is brutal.

Iterator helpers solve this by attaching transformation methods directly to the iterator protocol. Each helper returns a new lazy iterator. Nothing executes until you pull the next value. Memory stays flat because only one element exists in the pipeline at a time.

## The Core Helpers

Every iterator produced by a generator function, a `Map`, a `Set`, or any object implementing the iterator protocol now inherits these methods from `Iterator.prototype`.

### map

```js
function* positiveIntegers() {
  let n = 1;
  while (true) yield n++;
}

const squares = positiveIntegers().map(n => n * n);

console.log(squares.next()); // { value: 1, done: false }
console.log(squares.next()); // { value: 4, done: false }
console.log(squares.next()); // { value: 9, done: false }
```

The generator never runs ahead. Each call to `.next()` pulls exactly one value through the pipeline.

### filter

```js
const evenSquares = positiveIntegers()
  .map(n => n * n)
  .filter(n => n % 2 === 0);

console.log(evenSquares.next()); // { value: 4, done: false }
console.log(evenSquares.next()); // { value: 16, done: false }
```

Chaining `.map()` then `.filter()` creates two lazy wrappers. No arrays are allocated at any point.

### take

```js
const firstFive = positiveIntegers()
  .map(n => n * n)
  .take(5);

console.log([...firstFive]); // [1, 4, 9, 16, 25]
```

`.take(n)` caps the iterator at `n` elements and then signals completion. This is what makes infinite generators safe to consume — you declaratively limit how many values flow through.

### drop

```js
const skipThreeTakeTwo = positiveIntegers().drop(3).take(2);
console.log([...skipThreeTakeTwo]); // [4, 5]
```

`.drop(n)` discards the first `n` values and forwards everything after. Combined with `.take()`, you get pagination over any iterable source.

### flatMap

```js
function* words() {
  yield "hello world";
  yield "iterator helpers";
}

const chars = words().flatMap(s => s.split(""));
console.log([...chars]);
// ['h','e','l','l','o',' ','w','o','r','l','d','i','t','e','r','a','t','o','r',' ','h','e','l','p','e','r','s']
```

The callback can return an iterable or an iterator. Each yielded collection is flattened one level into the output stream, lazily.

## Composing with Generators

The real power appears when you combine iterator helpers with generator functions that wrap I/O or other async boundaries.

```js
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";

function* lines(filePath) {
  const rl = createInterface({ input: createReadStream(filePath) });
  for await (const line of rl) {
    yield line;
  }
}

// Process a massive CSV: skip the header, extract the third column, take 100 rows
const results = lines("data.csv")
  .drop(1)
  .map(line => line.split(",")[2])
  .filter(value => value !== "")
  .take(100)
  .toArray();
```

No matter how large `data.csv` is, the pipeline holds at most one line in memory at a time, and it stops reading after 100 qualifying rows.

## Processing Large Datasets Without Arrays

Consider a database driver that returns a cursor as an iterator:

```js
const cursor = db.query("SELECT * FROM events WHERE year = 2026");

const summary = cursor
  .filter(row => row.status === "active")
  .map(row => ({ id: row.id, name: row.name, date: row.created_at }))
  .take(500)
  .reduce((acc, row) => {
    acc[row.date] = (acc[row.date] || 0) + 1;
    return acc;
  }, {});
```

The entire pipeline streams. `.reduce()` is a terminal method — it consumes the iterator and returns a single value. You process up to 500 active rows without ever materializing the full result set.

### Terminal vs. Lazy

Understanding which helpers are lazy and which are terminal is essential:

| Lazy (returns iterator) | Terminal (returns value) |
|------------------------|------------------------|
| `.map()` | `.reduce()` |
| `.filter()` | `.toArray()` |
| `.take()` | `.forEach()` |
| `.drop()` | `.some()` |
| `.flatMap()` | `.every()` |
| | `.find()` |

Lazy helpers build up the pipeline. Terminal helpers execute it.

## Iterator.from: Wrapping Plain Iterables

Not every iterable yields an iterator that inherits from `Iterator.prototype`. Plain objects with a `[Symbol.iterator]` method might return a bare `{ next() {} }` object. `Iterator.from()` wraps any iterable or iterator so the helpers are available:

```js
const raw = {
  [Symbol.iterator]() {
    let i = 0;
    return { next() { return i < 5 ? { value: i++, done: false } : { done: true }; } };
  }
};

const doubled = Iterator.from(raw).map(n => n * 2).toArray();
console.log(doubled); // [0, 2, 4, 6, 8]
```

This is the universal adapter. Any legacy iterable becomes a first-class participant in the helpers pipeline.

## Polyfills

For environments that have not shipped iterator helpers yet, the `core-js` polyfill covers the full proposal:

```bash
npm install core-js
```

```js
import "core-js/proposals/iterator-helpers-stage-3-2";
```

The `es-iterator-helpers` package by ljharb is another option that provides spec-compliant shims and can be imported selectively.

Both polyfills patch `Iterator.prototype` so existing generator-based code gains the methods without any refactoring.

## When to Reach for Iterator Helpers

Use iterator helpers when your data source is naturally sequential and potentially large: file streams, database cursors, paginated API responses, sensor data, or infinite generators. If you already have a small array in memory, the classic array methods are fine — they are well-optimized and familiar. But the moment you find yourself writing `[...generator].filter(...).slice(0, n)`, replace it with `.filter(...).take(n)`. You will eliminate the intermediate array, reduce peak memory, and stop pulling values you never needed.

Iterator helpers are a fundamental shift in how JavaScript handles sequential data. They bring the lazy-evaluation paradigm that languages like Python, Rust, and Haskell have long enjoyed directly into the iterator protocol — no libraries, no wrappers, just the language doing what it should have done from the start.
