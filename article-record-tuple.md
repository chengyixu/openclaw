# Record and Tuple: Immutable Data Structures Coming to JavaScript

JavaScript has always treated objects and arrays as mutable by default. You can freeze them with `Object.freeze`, but that only goes one level deep, returns the same reference type, and offers no structural equality. The TC39 Record and Tuple proposal (currently at Stage 2) introduces two new deeply immutable primitive types that solve all three problems at once.

## What Are Records and Tuples?

Records and Tuples are the immutable counterparts of plain objects and arrays. They use a `#` prefix syntax:

```js
// Tuple — immutable array
const coords = #[10, 20, 30];

// Record — immutable object
const config = #{
  host: "localhost",
  port: 3000,
  debug: true,
};
```

They look like objects and arrays, but they behave like primitives. You cannot mutate them, they compare by value instead of by reference, and they can only contain other primitives (including nested Records and Tuples).

```js
// Attempting mutation throws a TypeError
config.port = 8080; // TypeError

// Nesting is fine — as long as every layer is also a Record or Tuple
const deepConfig = #{
  server: #{ host: "0.0.0.0", port: 443 },
  allowedOrigins: #["https://example.com", "https://app.example.com"],
};
```

If you try to put a mutable object inside a Record or Tuple, you get a `TypeError` at creation time. This constraint guarantees immutability all the way down — no more surprise mutations buried three levels deep.

## Deep Equality by Value

This is the feature that makes Records and Tuples transformative. Plain objects in JavaScript compare by reference:

```js
// Objects — reference equality
{ x: 1, y: 2 } === { x: 1, y: 2 }  // false

// Records — value equality
#{ x: 1, y: 2 } === #{ x: 1, y: 2 }  // true

// Tuples — value equality
#[1, 2, 3] === #[1, 2, 3]  // true
```

This works at any depth:

```js
const a = #{ user: #{ name: "Ada", scores: #[98, 95, 100] } };
const b = #{ user: #{ name: "Ada", scores: #[98, 95, 100] } };

a === b; // true — deep structural equality, zero custom code
```

No more `JSON.stringify` comparisons, no more `lodash.isEqual`, no more hand-rolled deep equality checks. The engine handles it natively, which means it can optimize internally with hash consing or interning.

## Records and Tuples as Map Keys

Because Records and Tuples compare by value, they work as `Map` keys in a way that plain objects never could:

```js
const cache = new Map();

// With objects, every call creates a new reference — cache misses every time
cache.set({ x: 1, y: 2 }, "result");
cache.get({ x: 1, y: 2 }); // undefined — different reference

// With Records, identical structure = identical key
cache.set(#{ x: 1, y: 2 }, "result");
cache.get(#{ x: 1, y: 2 }); // "result" — same value = same key
```

This unlocks compound keys for caches, memoization tables, and lookup structures without serializing to strings. You can key a Map on a combination of parameters directly:

```js
const memoized = new Map();

function expensiveCalc(params) {
  const key = #{ a: params.a, b: params.b, mode: params.mode };
  if (memoized.has(key)) return memoized.get(key);
  const result = /* heavy computation */;
  memoized.set(key, result);
  return result;
}
```

## Practical Use Case: Immutable CLI Config Objects

In CLI tools, configuration objects get passed around, merged, and occasionally mutated by plugins or middleware in ways that create subtle bugs. Records solve this cleanly:

```js
// Define default config as a Record
const DEFAULT_CONFIG = #{
  verbose: false,
  output: "json",
  timeout: 30000,
  retries: 3,
  headers: #{ "Content-Type": "application/json" },
};

// "Updating" a Record returns a new Record (spread-like syntax via Record.from or spread proposal)
function mergeConfig(base, overrides) {
  return #{
    ...base,
    ...overrides,
  };
}

const userConfig = mergeConfig(DEFAULT_CONFIG, #{ verbose: true, timeout: 60000 });

// Original is untouched — guaranteed
DEFAULT_CONFIG.verbose; // false
userConfig.verbose;     // true

// Easy change detection
if (userConfig !== DEFAULT_CONFIG) {
  console.log("Custom config detected");
}
```

No plugin can accidentally mutate the default config. No deep clone is needed before passing it around. And checking whether the config changed is a single `===` comparison instead of a deep diff.

## How They Interact with Existing JavaScript

Records and Tuples play well with existing patterns:

```js
// Destructuring works as expected
const #{ host, port } = #{ host: "localhost", port: 3000 };

// Spread into new Records
const updated = #{ ...original, port: 8080 };

// Array methods return Tuples when called on Tuples
const doubled = #[1, 2, 3].map(x => x * 2); // #[2, 4, 6]

// typeof returns new types
typeof #{ a: 1 };  // "record"
typeof #[1, 2];    // "tuple"

// JSON.stringify works
JSON.stringify(#{ a: 1, b: #[2, 3] }); // '{"a":1,"b":[2,3]}'

// Conversion from existing objects
const obj = { x: 1, y: 2 };
const rec = Record(obj);        // #{ x: 1, y: 2 }
const tup = Tuple.from([1, 2]); // #[1, 2]
```

## Current Status and Polyfills

The proposal is at TC39 Stage 2, which means the committee agrees the problem is worth solving and the general shape is accepted, but details may still change. No browser ships native support yet.

For production use today, there are two solid polyfill paths:

**@bloomberg/record-tuple-polyfill** — Bloomberg's official polyfill that provides `Record()` and `Tuple()` factory functions. Value equality works via a custom comparison, not `===`, since polyfills cannot override the equality operator:

```js
import { Record, Tuple } from "@bloomberg/record-tuple-polyfill";

const r1 = Record({ x: 1, y: 2 });
const r2 = Record({ x: 1, y: 2 });
Record.isRecord(r1);       // true
r1 === r2;                 // false (polyfill limitation)
Record.equal(r1, r2);      // true
```

**@babel/plugin-proposal-record-and-tuple** — A Babel plugin that lets you write the `#[]` and `#{}` syntax in your source code and compiles it down to polyfill calls. Pair it with the Bloomberg polyfill for the runtime:

```json
{
  "plugins": [
    ["@babel/plugin-proposal-record-and-tuple", { "importPolyfill": true }]
  ]
}
```

For libraries like Immutable.js or Immer users: Records and Tuples are not a full replacement for every immutable data structure pattern, but they cover the most common cases (config objects, cache keys, state snapshots) with zero library overhead once engines ship native support.

## Why This Matters

JavaScript's lack of built-in immutable value types has spawned an entire ecosystem of workarounds: `Object.freeze`, `structuredClone`, Immutable.js, Immer, spread-heavy Redux reducers, and custom deep equality functions. Records and Tuples collapse all of that into two primitive types that the engine understands natively.

The performance implications are significant. Engines can intern Records and Tuples, skip deep comparisons when hash values match, and optimize memory by deduplicating identical structures. For React developers, this means `useMemo` and `React.memo` comparisons become trivial. For Node.js CLI authors, it means config objects that are genuinely safe to pass across module boundaries.

The `#` syntax is clean, the semantics are predictable, and the interop with existing JavaScript patterns is smooth. When this lands — and the committee momentum suggests it will — it will be the most impactful primitive type addition since `Symbol`.

Keep an eye on the [proposal repository](https://github.com/tc39/proposal-record-tuple) and start experimenting with the Babel plugin today. Your future codebase will thank you.
