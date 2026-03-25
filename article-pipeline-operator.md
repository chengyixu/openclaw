# The Pipeline Operator: Composable Data Transformation in JavaScript

The JavaScript ecosystem has long grappled with a fundamental tension: how do you chain multiple data transformations in a way that is both readable and maintainable? Nested function calls read inside-out. Method chaining requires wrapping everything in a class. Intermediate variables clutter scope. The TC39 pipeline operator proposal — currently at Stage 2 — offers a language-level answer that could reshape how we write JavaScript.

## The Problem With Nesting

Consider a common scenario: you receive raw API data and need to normalize it, filter it, sort it, and format it for display. Without any special tooling, JavaScript forces you into one of two awkward patterns.

The first is deep nesting:

```javascript
const result = formatForDisplay(
  sortByDate(
    filterActive(
      normalizeKeys(rawData)
    )
  )
);
```

You read this inside-out — `normalizeKeys` runs first, but it appears deepest in the expression. As the chain grows, indentation spirals and comprehension drops.

The second is intermediate variables:

```javascript
const normalized = normalizeKeys(rawData);
const filtered = filterActive(normalized);
const sorted = sortByDate(filtered);
const result = formatForDisplay(sorted);
```

Readable, but now you have four bindings that exist solely to shuttle data from one step to the next. In a larger function, these names pollute scope and create cognitive overhead.

## Enter the Pipeline Operator

The pipeline operator `|>` lets you write the same transformation as a left-to-right chain:

```javascript
const result = rawData
  |> normalizeKeys(%)
  |> filterActive(%)
  |> sortByDate(%)
  |> formatForDisplay(%);
```

Data flows top to bottom, left to right — exactly the order of execution. The `%` token (called the "topic reference") represents the value produced by the previous step. This is the **Hack-style** pipe, named after the Hack programming language where the concept originated.

### Why Hack-Style Won

Earlier iterations of this proposal used an **F#-style** pipe, where the operator would implicitly pass the previous value as the sole argument to a unary function:

```javascript
// F#-style (withdrawn)
const result = rawData
  |> normalizeKeys
  |> filterActive
  |> sortByDate
  |> formatForDisplay;
```

This looks cleaner for simple unary calls, but it breaks down the moment you need to pass additional arguments, use methods, or invoke `await`. You end up writing arrow function wrappers everywhere:

```javascript
// F#-style with extra args — awkward
rawData
  |> normalizeKeys
  |> (x => filterByStatus(x, 'active'))
  |> (x => x.sort(compareDates))
  |> formatForDisplay;
```

Hack-style handles all of these naturally because you explicitly place the topic reference wherever the value belongs:

```javascript
rawData
  |> normalizeKeys(%)
  |> filterByStatus(%, 'active')
  |> %.sort(compareDates)
  |> formatForDisplay(%);
```

The TC39 committee chose Hack-style for this flexibility. It handles unary functions, multi-argument functions, method calls, `await` expressions, and even ternaries — all with the same syntax.

## How It Compares to Userland Solutions

### The `pipe()` Utility

Functional libraries and hand-rolled utilities have offered `pipe()` for years:

```javascript
const pipe = (...fns) => (x) => fns.reduce((v, f) => f(v), x);

const process = pipe(normalizeKeys, filterActive, sortByDate, formatForDisplay);
const result = process(rawData);
```

This is elegant for point-free composition of unary functions. But it suffers the same limitation as F#-style pipes: multi-argument functions require wrapping. It also produces opaque stack traces — when `filterActive` throws, the error points into the `reduce` internals rather than your pipeline step. The native operator would give engines the ability to produce clean stack traces since each step is a distinct expression.

### Lodash/fp

Lodash's functional programming module takes `pipe()` further with auto-curried, data-last functions:

```javascript
import { flow, filter, sortBy, map } from 'lodash/fp';

const process = flow(
  filter({ active: true }),
  sortBy('createdAt'),
  map(formatItem)
);
```

This is powerful but requires buying into an entire ecosystem of curried wrappers. You cannot easily mix lodash/fp functions with standard library methods, DOM APIs, or async operations. The pipeline operator works with any expression — no library buy-in required.

## Practical Application: CLI Data Processing

Where the pipeline operator truly shines is in scripting and CLI tool development, where you frequently chain transformations on structured data. Consider a Node.js script that processes a CSV log file:

```javascript
import { readFile } from 'fs/promises';

const report = await readFile('./access.log', 'utf8')
  |> %.split('\n')
  |> %.filter(line => line.length > 0)
  |> %.map(line => line.split(','))
  |> %.map(([timestamp, path, status]) => ({ timestamp, path, status: Number(status) }))
  |> %.filter(entry => entry.status >= 400)
  |> %.sort((a, b) => b.status - a.status)
  |> %.slice(0, 20)
  |> JSON.stringify(%, null, 2);

console.log(report);
```

Each step is self-documenting. The data flows linearly from raw file content to a formatted JSON report of the top 20 error responses. Try writing that as nested calls — it would be unreadable.

This pattern maps directly to Unix pipes. Just as you would write `cat log | grep | sort | head` in a shell, the pipeline operator lets you write the JavaScript equivalent with the same directional clarity.

## Combining With Await

One of the strongest arguments for Hack-style pipes is async integration:

```javascript
const user = userId
  |> await fetchUser(%)
  |> %.profile
  |> sanitizeHtml(%)
  |> { name: %.displayName, bio: %.aboutMe };
```

With `pipe()` utilities, mixing sync and async steps requires either a dedicated `pipeAsync()` variant or manually interspersing `.then()` calls. The pipeline operator handles it inline because `await` is just another expression.

## Current Status and What to Do Today

The proposal sits at Stage 2 in TC39, meaning the committee has agreed on the problem and the general approach, but the spec is still being refined. The topic token (`%`) may change — `^^` and `#` have been discussed. Babel offers an experimental plugin (`@babel/plugin-proposal-pipeline-operator`) so you can experiment today.

Should you adopt it in production? Not yet — Stage 2 proposals can still change significantly or stall. But you should understand the pattern, because the mental model of left-to-right data flow is valuable regardless of syntax. Use `pipe()` utilities or method chaining now, and when the operator lands, your code will be ready for a clean migration.

The pipeline operator is not just syntactic sugar. It is a statement about how JavaScript developers think about data: as something that flows through transformations, one step at a time, in the order you read it.
