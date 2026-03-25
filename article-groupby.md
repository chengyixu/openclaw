# Object.groupBy and Map.groupBy: Native Data Grouping in JavaScript

Grouping data is one of the most common operations in programming. For years, JavaScript developers reached for `lodash.groupBy` or wrote their own `reduce`-based helpers to split arrays into categories. With ES2024, the language finally ships two built-in methods that handle this natively: `Object.groupBy` and `Map.groupBy`. This article covers both methods, compares them to the lodash approach, and walks through practical examples including grouping CLI output data and using `Map.groupBy` for non-string keys.

## The Problem Before ES2024

Before native grouping, the standard approach looked like this:

```js
const items = [
  { name: 'apple', type: 'fruit' },
  { name: 'carrot', type: 'vegetable' },
  { name: 'banana', type: 'fruit' },
];

const grouped = items.reduce((acc, item) => {
  const key = item.type;
  (acc[key] ??= []).push(item);
  return acc;
}, {});
```

It works, but it is verbose and error-prone. Most teams pulled in `lodash.groupBy` to avoid writing this repeatedly. That meant adding a dependency for a single utility function, inflating bundle size, and introducing a third-party API where a standard one should exist.

## Object.groupBy: The Direct Replacement

`Object.groupBy` is a static method that takes an iterable and a callback. The callback returns a string key for each element, and the method returns a null-prototype object whose properties are arrays of the grouped elements.

```js
const users = [
  { name: 'Alice', role: 'admin' },
  { name: 'Bob', role: 'editor' },
  { name: 'Carol', role: 'admin' },
  { name: 'Dave', role: 'editor' },
  { name: 'Eve', role: 'viewer' },
];

const byRole = Object.groupBy(users, (user) => user.role);

console.log(byRole.admin);
// [{ name: 'Alice', role: 'admin' }, { name: 'Carol', role: 'admin' }]

console.log(byRole.editor);
// [{ name: 'Bob', role: 'editor' }, { name: 'Dave', role: 'editor' }]
```

A few things to note. The returned object has a `null` prototype, meaning it does not inherit from `Object.prototype`. There is no `hasOwnProperty`, no `toString`, and no risk of prototype pollution. This is a deliberate design choice that makes the result safer to use as a dictionary.

The callback receives two arguments: the current element and its index. The return value is coerced to a string (just like object property keys always are).

## Comparison with lodash.groupBy

The lodash version has a nearly identical API:

```js
import groupBy from 'lodash/groupBy';

const byRole = groupBy(users, (user) => user.role);
```

The differences are subtle but meaningful:

| Feature | `Object.groupBy` | `lodash.groupBy` |
|---|---|---|
| Prototype | `null` (no inherited props) | Standard `Object.prototype` |
| Dependency | None (built-in) | `lodash` package required |
| Bundle impact | Zero | ~600 bytes (tree-shaken) |
| Shorthand syntax | No | Yes (`groupBy(arr, 'key')`) |
| TypeScript support | Built into `lib.esnext` | Via `@types/lodash` |

For new projects, `Object.groupBy` eliminates the need for lodash entirely in this use case. For existing codebases, migration is straightforward since the callback signature is compatible.

## Practical Example: Grouping CLI Output Data

Suppose you are building a CLI tool that lists GitHub issues and groups them by label. After fetching the data via the GitHub API, you have an array of issue objects:

```js
const issues = [
  { number: 101, title: 'Fix login bug', label: 'bug' },
  { number: 102, title: 'Add dark mode', label: 'feature' },
  { number: 103, title: 'Crash on startup', label: 'bug' },
  { number: 104, title: 'Update docs', label: 'docs' },
  { number: 105, title: 'Refactor auth module', label: 'feature' },
];

const grouped = Object.groupBy(issues, (issue) => issue.label);

for (const [label, items] of Object.entries(grouped)) {
  console.log(`\n[${label.toUpperCase()}]`);
  items.forEach((issue) => {
    console.log(`  #${issue.number} — ${issue.title}`);
  });
}
```

Output:

```
[BUG]
  #101 — Fix login bug
  #103 — Crash on startup

[FEATURE]
  #102 — Add dark mode
  #105 — Refactor auth module

[DOCS]
  #104 — Update docs
```

This pattern replaces dozens of lines of manual reduce logic with a single method call. In CLI tools where readability and maintainability matter (you are shipping source code, not minified bundles), the clarity gain is significant.

## Map.groupBy: When Keys Are Not Strings

`Object.groupBy` coerces keys to strings. That is fine for most cases, but sometimes you need richer key types. `Map.groupBy` returns a `Map` instead of a plain object, which means keys can be any value: objects, numbers, booleans, or even DOM elements.

```js
const products = [
  { name: 'Laptop', price: 999 },
  { name: 'Phone', price: 699 },
  { name: 'Tablet', price: 499 },
  { name: 'Monitor', price: 349 },
  { name: 'Keyboard', price: 79 },
];

const priceRange = (product) => {
  if (product.price >= 500) return 'premium';
  if (product.price >= 200) return 'mid';
  return 'budget';
};

const grouped = Map.groupBy(products, priceRange);

console.log(grouped.get('premium'));
// [{ name: 'Laptop', price: 999 }, { name: 'Phone', price: 699 }]
```

But the real power comes with object keys. Consider grouping items by a shared reference:

```js
const CATEGORIES = {
  HOT: { label: 'Hot', threshold: 30 },
  WARM: { label: 'Warm', threshold: 20 },
  COLD: { label: 'Cold', threshold: 10 },
};

const readings = [
  { city: 'Phoenix', temp: 42 },
  { city: 'Denver', temp: 25 },
  { city: 'Anchorage', temp: 5 },
  { city: 'Miami', temp: 35 },
  { city: 'Seattle', temp: 18 },
];

const grouped = Map.groupBy(readings, (r) => {
  if (r.temp >= 30) return CATEGORIES.HOT;
  if (r.temp >= 20) return CATEGORIES.WARM;
  return CATEGORIES.COLD;
});

for (const [category, cities] of grouped) {
  console.log(`${category.label}: ${cities.map((c) => c.city).join(', ')}`);
}
// Hot: Phoenix, Miami
// Warm: Denver
// Cold: Anchorage, Seattle
```

Because `Map` uses reference equality for object keys, the same `CATEGORIES.HOT` object is reused as the key. This would be impossible with `Object.groupBy`, which would coerce the object key to `"[object Object]"` and collapse all groups into one.

## Browser and Runtime Support

Both methods are supported in Chrome 117+, Firefox 119+, Safari 17.4+, Node.js 21+, and Deno 1.37+. For older environments, the core-js polyfill covers both methods. Since the methods are static (called on `Object` and `Map`, not on array instances), they do not conflict with existing prototype extensions.

## When to Use Which

Use `Object.groupBy` when your keys are strings or can be meaningfully coerced to strings. This covers the vast majority of cases: grouping by category, status, type, role, or any other string property.

Use `Map.groupBy` when you need object keys, need to preserve key insertion order with non-string types, or want to attach metadata directly to the grouping key.

## Conclusion

`Object.groupBy` and `Map.groupBy` fill a long-standing gap in JavaScript's standard library. They replace lodash imports, eliminate hand-rolled reduce patterns, and make grouping a first-class operation. The null-prototype return of `Object.groupBy` is a welcome safety feature, and `Map.groupBy` opens the door to grouping patterns that were previously awkward to implement. If your runtime supports ES2024, start using them today.
