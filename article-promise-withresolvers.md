# Promise.withResolvers: The Missing Promise Constructor

JavaScript's `Promise` has been around since ES2015, but for over eight years, one pattern remained stubbornly awkward: creating a promise whose `resolve` and `reject` functions you need to call from *outside* the constructor callback. ES2024 finally fixes this with `Promise.withResolvers()`.

## The Problem: Deferred Promises Were Always a Hack

Every JavaScript developer who has worked with promises long enough has written something like this:

```js
let resolve, reject;
const promise = new Promise((res, rej) => {
  resolve = res;
  reject = rej;
});
```

You hoist the resolver functions out of the constructor so you can call them later, somewhere else in your code. This is the "deferred" pattern, and it shows up constantly in event-driven code, test harnesses, worker communication, and CLI tools that wrap callback-based APIs.

The problem is obvious: you are declaring `let` variables, relying on the constructor callback running synchronously (it does, but nothing in the API makes that guarantee explicit), and hoping nobody accidentally shadows `resolve` before it gets assigned. It works, but it is a hack dressed up as idiomatic code.

Libraries like jQuery, Bluebird, and Q all shipped their own `Deferred` objects years ago precisely because the native API lacked this. The TC39 committee finally agreed: the pattern is universal enough to deserve first-class support.

## The Solution: `Promise.withResolvers()`

The API is minimal. It returns a plain object with three properties:

```js
const { promise, resolve, reject } = Promise.withResolvers();
```

That is it. `promise` is a standard `Promise` instance. `resolve` and `reject` work exactly like the arguments passed to the `new Promise` executor. No hoisting, no mutable variables, no ceremony.

The method is generic: it works on any subclass of `Promise` that has a compatible constructor, so custom promise implementations get it for free.

## Head-to-Head: Constructor vs. `withResolvers`

Consider a function that wraps Node's `child_process.exec`:

**Before (constructor pattern):**

```js
function run(cmd) {
  return new Promise((resolve, reject) => {
    exec(cmd, (err, stdout, stderr) => {
      if (err) return reject(new Error(stderr));
      resolve(stdout.trim());
    });
  });
}
```

This works fine for simple cases. The resolve/reject stay inside the callback scope, and everything is tidy. But what happens when the logic around resolution is more complex, or when the promise needs to be resolved from a completely different code path?

**After (withResolvers pattern):**

```js
function run(cmd) {
  const { promise, resolve, reject } = Promise.withResolvers();
  exec(cmd, (err, stdout, stderr) => {
    if (err) return reject(new Error(stderr));
    resolve(stdout.trim());
  });
  return promise;
}
```

For this trivial case, both are comparable. The real difference emerges when resolution and promise creation live in different scopes.

## Where It Shines: Event-Based CLI Code

CLI tools constantly deal with streams, signals, and events where you need to hand a promise to one part of your code and resolve it from another. Here is a realistic example: a CLI that reads stdin until the user presses Ctrl+D.

```js
function readAllStdin() {
  const { promise, resolve } = Promise.withResolvers();
  const chunks = [];

  process.stdin.on("data", (chunk) => chunks.push(chunk));
  process.stdin.on("end", () => resolve(Buffer.concat(chunks).toString()));
  process.stdin.resume();

  return promise;
}

const input = await readAllStdin();
console.log(`Received ${input.length} bytes`);
```

Without `withResolvers`, you would nest the entire event-wiring block inside a `new Promise(...)` constructor, pushing the actual logic one indent level deeper for no semantic reason.

Another common CLI scenario: waiting for a specific event with a timeout.

```js
function waitForReady(emitter, timeoutMs = 5000) {
  const { promise, resolve, reject } = Promise.withResolvers();

  const timer = setTimeout(() => reject(new Error("Timeout")), timeoutMs);

  emitter.once("ready", (data) => {
    clearTimeout(timer);
    resolve(data);
  });

  return promise;
}
```

The control flow reads top to bottom. You create the deferred, wire up your events, and return the promise. There is no nesting, no hoisted variables, and no ambiguity about when `resolve` becomes available.

## Wrapping Callbacks Cleanly

Node.js is full of callback-based APIs that predate promises. `Promise.withResolvers` makes wrapping them cleaner, especially when you need to attach the resolver to an object or pass it to a different function:

```js
const pending = new Map();

function request(id, payload) {
  const { promise, resolve, reject } = Promise.withResolvers();
  pending.set(id, { resolve, reject });
  socket.send(JSON.stringify({ id, payload }));
  return promise;
}

socket.on("message", (raw) => {
  const { id, result, error } = JSON.parse(raw);
  const entry = pending.get(id);
  if (!entry) return;
  pending.delete(id);
  error ? entry.reject(new Error(error)) : entry.resolve(result);
});
```

This request/response multiplexer pattern appears in WebSocket clients, IPC channels, and RPC libraries. Storing `{ resolve, reject }` in a map is natural with `withResolvers`. With the constructor pattern, you would need the awkward `let` hoisting trick for every in-flight request.

## Browser and Runtime Support

`Promise.withResolvers` is supported in all major browsers (Chrome 119+, Firefox 121+, Safari 17.4+), Node.js 22+, Deno, and Bun. For older environments, the polyfill is four lines:

```js
Promise.withResolvers ??= function () {
  let resolve, reject;
  const promise = new this((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};
```

## The Takeaway

`Promise.withResolvers` does not unlock new capabilities. Everything it does was already possible with the constructor and variable hoisting. What it provides is *clarity*. It eliminates a class of boilerplate that obscured intent, and it turns a well-known hack into a standardized one-liner. For anyone writing event-driven JavaScript, whether in the browser, on the server, or in a CLI tool, it is one of those small additions that immediately feels like it should have existed from the start.
