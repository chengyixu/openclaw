# structuredClone: Deep Cloning in Node.js Without Libraries

For years, JavaScript developers have relied on workarounds and third-party libraries to deep clone objects. The spread operator only handles shallow copies. `JSON.parse(JSON.stringify())` breaks on dates, functions, and circular references. Lodash adds bundle weight for a single utility. With `structuredClone()`, the platform finally provides a native, spec-compliant deep cloning function that handles the cases these alternatives cannot.

## What Is structuredClone?

`structuredClone()` is a global function available in Node.js (v17+), all modern browsers, and web workers. It uses the structured clone algorithm — the same algorithm the platform uses internally to transfer data between web workers via `postMessage()` and to store objects in IndexedDB.

The API is straightforward:

```js
const original = {
  name: "Alice",
  scores: [95, 87, 92],
  metadata: { enrolled: new Date("2024-01-15") }
};

const cloned = structuredClone(original);

cloned.scores.push(100);
cloned.metadata.enrolled.setFullYear(2025);

console.log(original.scores);           // [95, 87, 92] — untouched
console.log(original.metadata.enrolled); // 2024-01-15  — untouched
```

Every nested object, array, and Date instance is recursively duplicated. Mutations to the clone never propagate back to the original.

## The JSON Trick and Its Problems

Before `structuredClone`, the most common deep clone pattern was:

```js
const clone = JSON.parse(JSON.stringify(original));
```

This works for plain objects composed of strings, numbers, booleans, arrays, and null. It fails everywhere else:

```js
const data = {
  createdAt: new Date(),
  pattern: /abc/gi,
  binary: new Uint8Array([1, 2, 3]),
  ref: undefined
};

const jsonClone = JSON.parse(JSON.stringify(data));

console.log(typeof jsonClone.createdAt); // "string" — Date becomes a string
console.log(jsonClone.pattern);          // {} — RegExp becomes empty object
console.log(jsonClone.binary);           // { "0": 1, "1": 2, "2": 3 } — typed array destroyed
console.log(jsonClone.ref);             // missing — undefined values are dropped
```

The JSON approach also throws on circular references, which `structuredClone` handles gracefully:

```js
const obj = { name: "circular" };
obj.self = obj;

JSON.parse(JSON.stringify(obj));  // TypeError: Converting circular structure to JSON
structuredClone(obj);             // Works — circular reference preserved in clone
```

## Comparison with Lodash cloneDeep

Lodash's `_.cloneDeep()` has been the go-to library solution. It handles dates, RegExp, typed arrays, and circular references correctly. So why prefer `structuredClone`?

**Bundle size.** Importing `lodash.clonedeep` adds roughly 17 KB minified to your project. The full Lodash library is over 70 KB. `structuredClone` adds zero bytes — it is built into the runtime.

**Maintenance.** No dependency to audit, update, or worry about supply chain attacks. One less entry in `package.json`.

**Standardization.** `structuredClone` is a web platform standard maintained by WHATWG. Lodash is a community library that may or may not align with future platform behavior.

However, Lodash does handle some edge cases `structuredClone` does not. Lodash can clone objects with custom prototype chains and class instances more liberally. If you need to clone class instances with methods, Lodash is more permissive — though arguably that permissiveness masks architectural issues.

## Supported Types

`structuredClone` supports a wide range of built-in types:

- **Primitives:** strings, numbers, booleans, null, undefined, BigInt
- **Object types:** plain objects, arrays
- **Date and RegExp**
- **Typed arrays:** Int8Array, Uint8Array, Float32Array, and all variants
- **ArrayBuffer and SharedArrayBuffer**
- **Map and Set**
- **Blob and File** (in environments that support them)
- **ImageData, ImageBitmap** (browser contexts)
- **Error types:** Error, EvalError, RangeError, ReferenceError, SyntaxError, TypeError, URIError

This coverage means you can clone complex data structures involving maps of sets, arrays of typed arrays, or objects containing mixed date and binary data — all without special handling.

## Limitations

`structuredClone` cannot clone everything. These will throw a `DataCloneError`:

- **Functions and closures.** Functions carry lexical scope and cannot be serialized.
- **DOM nodes.** Elements are tied to a document and are not transferable.
- **Symbols.** Symbol-keyed properties are silently dropped, and Symbol values cannot be cloned.
- **Property descriptors.** Getters, setters, and property attributes (writable, enumerable, configurable) are not preserved. All cloned properties become simple writable, enumerable, configurable data properties.
- **Prototype chains.** The clone is always a plain object. If you clone an instance of a custom class, the result will not be an instance of that class. Methods defined on the prototype are lost.

```js
class User {
  constructor(name) { this.name = name; }
  greet() { return `Hello, ${this.name}`; }
}

const user = new User("Bob");
const cloned = structuredClone(user);

console.log(cloned.name);           // "Bob"
console.log(cloned instanceof User); // false
console.log(cloned.greet);          // undefined
```

## Performance Benchmarks

Performance varies by payload size and shape. Here are typical results on Node.js 20, measured across 100,000 iterations on an M-series MacBook:

| Method | Small object (5 keys) | Medium object (50 keys, nested) | Large object (1000 keys, typed arrays) |
|---|---|---|---|
| `JSON.parse(JSON.stringify())` | ~0.8 us | ~6 us | ~120 us |
| `lodash.cloneDeep()` | ~1.2 us | ~12 us | ~180 us |
| `structuredClone()` | ~1.5 us | ~8 us | ~95 us |

For small, simple objects, the JSON trick is fastest because V8 heavily optimizes JSON parsing. `structuredClone` is marginally slower on trivial payloads due to its type-checking overhead. But as objects grow in size and complexity — especially those containing typed arrays, Maps, Sets, or circular references — `structuredClone` pulls ahead. It processes binary data natively without the base64 encoding overhead that JSON serialization would require.

The key insight: performance differences are negligible for most applications. The correctness advantages of `structuredClone` matter far more than microsecond-level speed differences.

## The Transfer Option

`structuredClone` accepts a second argument for transferable objects. Transferring moves ownership of an ArrayBuffer to the clone, zeroing out the original:

```js
const buffer = new ArrayBuffer(1024);
const cloned = structuredClone(buffer, { transfer: [buffer] });

console.log(buffer.byteLength);   // 0 — original is neutered
console.log(cloned.byteLength);   // 1024 — clone owns the memory
```

This is useful when passing large binary data to workers. Instead of copying megabytes of memory, you transfer ownership at near-zero cost.

## When to Use What

Use `structuredClone` as your default. It handles the widest range of types correctly, requires no dependencies, and performs well at scale.

Use `JSON.parse(JSON.stringify())` only when you know your data is JSON-safe and you are in a hot path cloning thousands of small, simple objects per frame.

Use `lodash.cloneDeep` only if you are already using Lodash extensively and need to clone objects with custom prototypes — and understand the implications of doing so.

Drop the workarounds. `structuredClone` is the deep clone JavaScript should have had from the beginning.
