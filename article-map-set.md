# Map and Set in CLI Tools: When Objects and Arrays Aren't Enough

JavaScript developers reaching for plain objects and arrays out of habit is one of the most common patterns in CLI tool codebases. For simple key-value storage or lists, they work fine. But CLI tools face specific challenges — deduplicating file paths, caching expensive computations, tracking visited nodes in dependency trees — where Map and Set are not just convenient alternatives but genuinely superior data structures. This article breaks down when and why you should reach for them.

## The Problem with Plain Objects as Key-Value Stores

Consider a CLI tool that processes configuration files across multiple directories. You need to cache parsed results so you don't re-read the same file twice. The instinct is to use a plain object:

```javascript
const cache = {};
cache[filePath] = parsedConfig;
```

This works until it doesn't. Plain objects carry prototype baggage. A config file named `constructor` or `toString` collides with inherited properties. You can work around this with `Object.create(null)`, but that's already an admission that objects aren't the right tool.

Map solves this cleanly:

```javascript
const cache = new Map();
cache.set(filePath, parsedConfig);
```

No prototype collisions. No surprises. But the real advantages go further.

## Non-String Keys Change Everything

Object keys are always coerced to strings. Map keys can be anything — objects, functions, numbers, even other Maps. In CLI tools, this matters more than you might expect.

Imagine a dependency resolver that needs to associate metadata with package objects:

```javascript
const packageMeta = new Map();
packageMeta.set(packageObj, { resolvedVersion: '2.1.0', depth: 3 });
```

With an object, you'd need to serialize the package to a string key, losing reference identity. Map preserves it. You can later check `packageMeta.has(packageObj)` using the exact same reference — no serialization, no chance of collision between two packages that happen to stringify the same way.

## Iteration Order Guarantees

Plain objects technically preserve insertion order for string keys in modern engines, but this behavior was unspecified for years and remains unintuitive with numeric keys (which sort numerically regardless of insertion order). Map guarantees insertion-order iteration, period.

For a CLI tool that displays processed items in the order they were encountered, this guarantee matters:

```javascript
const results = new Map();
for (const file of inputFiles) {
  results.set(file, await processFile(file));
}
// Iteration follows the exact order files were processed
for (const [file, result] of results) {
  console.log(`${file}: ${result.status}`);
}
```

Map also exposes a `.size` property — a constant-time operation. With objects, you need `Object.keys(obj).length`, which allocates an entire array just to count entries.

## Set: Deduplication Without the Ceremony

Arrays are the default list structure, but deduplication with arrays is awkward:

```javascript
if (!seenFiles.includes(filePath)) {
  seenFiles.push(filePath);
}
```

This is O(n) on every check. For a CLI tool scanning thousands of files, it adds up. Set handles this natively:

```javascript
const seenFiles = new Set();
seenFiles.add(filePath); // duplicates are ignored automatically
```

Lookup is O(1). No manual checking. No accidental duplicates. When you need the deduplicated list as an array, spread it: `[...seenFiles]`.

A practical example: a CLI tool that accepts multiple glob patterns from the user. Different patterns can match the same files. Set eliminates duplicates without any extra logic:

```javascript
const allFiles = new Set();
for (const pattern of patterns) {
  const matches = glob.sync(pattern);
  matches.forEach(f => allFiles.add(path.resolve(f)));
}
```

Resolving paths before adding them to the Set catches duplicates that differ only in relative notation (`./src/index.js` vs `src/index.js`).

## WeakMap: Metadata That Cleans Up After Itself

CLI tools that process large file trees sometimes need to attach temporary metadata to objects — parsed ASTs, validation results, computed hashes. If you store these in a regular Map, the metadata keeps the original objects alive in memory even after you're done with them.

WeakMap holds references weakly. When the key object is garbage collected, the entry disappears:

```javascript
const astCache = new WeakMap();

function getAST(fileObj) {
  if (astCache.has(fileObj)) return astCache.get(fileObj);
  const ast = parse(fileObj.content);
  astCache.set(fileObj, ast);
  return ast;
}
```

Once `fileObj` goes out of scope elsewhere in your program, the cached AST is eligible for garbage collection too. For long-running CLI tools or watch-mode processes that repeatedly process changing files, this prevents memory leaks without manual cache invalidation.

The tradeoff: WeakMap is not iterable and has no `.size` property. You cannot enumerate its contents. This is by design — since entries can vanish at any time due to garbage collection, iteration would be non-deterministic.

## Real CLI Patterns

**Option deduplication.** CLI tools that merge options from multiple sources (defaults, config files, environment variables, command-line flags) can use Set to track which options have been explicitly set, preventing lower-priority sources from overriding higher-priority ones.

**Cycle detection in dependency graphs.** When walking a dependency tree, a Set of visited node references catches circular dependencies immediately: if `visited.has(node)` is true, you've found a cycle.

**Command registries.** A Map from command names to handler functions is cleaner than a switch statement or object lookup, especially when commands might be registered dynamically by plugins.

**Memoization with complex keys.** When a function's cache key involves multiple parameters, you can use nested Maps rather than concatenating parameters into a fragile string key:

```javascript
const memo = new Map();
function expensiveOp(a, b) {
  if (!memo.has(a)) memo.set(a, new Map());
  if (!memo.get(a).has(b)) memo.get(a).set(b, compute(a, b));
  return memo.get(a).get(b);
}
```

## When to Stay with Objects and Arrays

Plain objects remain the right choice for static configuration, JSON-serializable data, and cases where you need object spread or destructuring syntax. Arrays are fine when order matters but uniqueness doesn't, or when you need methods like `.map()`, `.filter()`, and `.reduce()` that Set lacks.

The decision is straightforward: if you're using an object as a dynamic key-value store with runtime-determined keys, use Map. If you're using an array primarily to track unique values, use Set. If you're attaching metadata to objects that should be garbage-collectible, use WeakMap.

These aren't exotic data structures. They've been in the language since ES2015. In CLI tools where performance and correctness both matter, they're often the simplest path to both.
