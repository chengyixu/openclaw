# TypeScript 5.x: Every New Feature You Need to Know

**Target:** Smashing Magazine / Honeybadger / LogRocket
**Word count:** ~2,800
**Author:** Wilson Xu

---

TypeScript has been moving fast. The 5.x release series, spanning from 5.0 in March 2023 through 5.5 in 2024, delivered some of the most developer-experience-focused improvements in the language's history. These aren't minor tweaks — decorators finally landed as an ECMAScript-aligned standard, the `using` keyword brought structured resource management to JavaScript, and inferred type predicates made type-narrowing code dramatically cleaner.

Whether you're maintaining a large codebase or starting a new project, this guide covers every meaningful addition from TypeScript 5.0 through 5.5, with concrete examples you can use today.

---

## TypeScript 5.0: Decorators (The ECMAScript Standard Way)

Decorators have been in TypeScript since version 1.5, but they were always experimental and based on an older TC39 proposal. TypeScript 5.0 replaced the legacy decorator system with an implementation aligned to the [ECMAScript Decorators proposal](https://github.com/tc39/proposal-decorators) (Stage 3 at the time of release).

The new decorators are **not** backward-compatible with the old `experimentalDecorators: true` ones. They have a different runtime behavior, different ordering, and don't require any compiler flag to enable.

### What Decorators Do Now

A decorator is a function applied to a class, method, accessor, field, or class itself. The new system passes a **context object** to every decorator, making it possible to introspect what's being decorated and register cleanup callbacks.

```typescript
// Method decorator: logs call duration
function logDuration(target: Function, context: ClassMethodDecoratorContext) {
  const methodName = String(context.name);

  return function (this: unknown, ...args: unknown[]) {
    const start = performance.now();
    const result = (target as Function).apply(this, args);
    const end = performance.now();
    console.log(`${methodName} took ${(end - start).toFixed(2)}ms`);
    return result;
  };
}

class DataProcessor {
  @logDuration
  processRecords(records: string[]): string[] {
    return records.map((r) => r.trim().toUpperCase());
  }
}

const dp = new DataProcessor();
dp.processRecords(["  hello  ", " world "]); // logs: processRecords took 0.12ms
```

### Class Decorators and the `addInitializer` Hook

Class decorators now receive a `context.addInitializer` callback, letting you run code after the class is instantiated:

```typescript
function singleton<T extends { new (...args: any[]): object }>(
  target: T,
  context: ClassDecoratorContext
) {
  let instance: InstanceType<T> | undefined;

  context.addInitializer(function (this: T) {
    // runs once after class definition
  });

  return class extends target {
    constructor(...args: any[]) {
      if (instance) return instance as InstanceType<T>;
      super(...args);
      instance = this as unknown as InstanceType<T>;
    }
  } as T;
}

@singleton
class Config {
  value = Math.random();
}

const a = new Config();
const b = new Config();
console.log(a === b); // true — same instance
```

### Migrating from Legacy Decorators

If you have a codebase using `experimentalDecorators: true` with libraries like TypeORM or older NestJS versions, you can't just remove the flag. Legacy and new decorators use separate runtime paths. Check your library's upgrade guide before migrating. NestJS 10+ supports the new decorators; TypeORM is still in progress.

---

## TypeScript 5.0: `const` Type Parameters

Generic functions infer the widest possible type by default. Pass `["a", "b"]` and TypeScript infers `string[]`, not the literal tuple `["a", "b"]`. The `const` modifier on a type parameter changes this behavior.

### The Problem

```typescript
function identity<T>(value: T): T {
  return value;
}

const result = identity(["a", "b", "c"]);
// result: string[]  — too wide, we lose the literal types
```

Before 5.0, you'd use `as const` at the call site. Now you can put the constraint directly on the generic:

```typescript
function identity<const T>(value: T): T {
  return value;
}

const result = identity(["a", "b", "c"]);
// result: readonly ["a", "b", "c"]  — literal types preserved!
```

### Real-World Use: Route Definitions

This is particularly useful when building typed route systems or configuration objects:

```typescript
function defineRoutes<const T extends readonly string[]>(routes: T): T {
  return routes;
}

const routes = defineRoutes(["/home", "/about", "/contact"]);
// routes: readonly ["/home", "/about", "/contact"]

type ValidRoute = (typeof routes)[number]; // "/home" | "/about" | "/contact"

function navigate(path: ValidRoute) {
  window.location.href = path;
}

navigate("/home");   // OK
navigate("/login");  // Error: Argument of type '"/login"' is not assignable
```

---

## TypeScript 5.1: Unrelated Types for Getters and Setters

Before 5.1, TypeScript required getter and setter types to be related — the getter return type had to be assignable to the setter's parameter, or vice versa. This prevented a very common JavaScript pattern where the setter accepts a broader input and normalizes it.

### The Old Restriction

```typescript
// TypeScript < 5.1 — this was an error
class Temperature {
  private _celsius: number = 0;

  get fahrenheit(): number {
    return this._celsius * 1.8 + 32;
  }

  // Error: 'get' and 'set' accessor must have the same type.
  set fahrenheit(value: number | string) {
    this._celsius = (Number(value) - 32) / 1.8;
  }
}
```

### The 5.1 Fix

```typescript
class Temperature {
  private _celsius: number = 0;

  get fahrenheit(): number {
    return this._celsius * 1.8 + 32;
  }

  // Now legal: setter accepts number | string, getter returns number
  set fahrenheit(value: number | string) {
    this._celsius = (Number(value) - 32) / 1.8;
  }
}

const t = new Temperature();
t.fahrenheit = "98.6"; // accepts string
console.log(t.fahrenheit); // 98.6 (number)
```

This also applies to `@types/react` — React's JSX types could now correctly model DOM attributes like `style` (accepts `string | CSSStyleDeclaration` on set, returns `CSSStyleDeclaration` on get).

### Linked JSX Element Return Types

TypeScript 5.1 also allowed functions to return `undefined` when used as JSX components, which React 18+ supports for rendering nothing. Previously you had to return `null` explicitly.

---

## TypeScript 5.2: `using` and `await using` (Explicit Resource Management)

The ECMAScript [Explicit Resource Management proposal](https://github.com/tc39/proposal-explicit-resource-management) introduces `using` — a `const` variant that automatically calls `[Symbol.dispose]()` when the variable goes out of scope. TypeScript 5.2 implemented it.

### The Problem It Solves

Resource cleanup (closing files, database connections, event listeners) is error-prone. `finally` blocks work but they're verbose and easy to forget:

```typescript
// Before: verbose and fragile
async function processFile(path: string) {
  const handle = await fs.open(path, "r");
  try {
    const content = await handle.readFile("utf-8");
    return content;
  } finally {
    await handle.close(); // easy to forget, easy to miss in code review
  }
}
```

### Using `using`

```typescript
import { open } from "node:fs/promises";

// Make FileHandle disposable
class DisposableFileHandle {
  constructor(private handle: Awaited<ReturnType<typeof open>>) {}

  async readFile(encoding: BufferEncoding) {
    return this.handle.readFile(encoding);
  }

  async [Symbol.asyncDispose]() {
    await this.handle.close();
    console.log("File handle closed automatically");
  }
}

async function processFile(path: string) {
  await using fh = new DisposableFileHandle(await open(path, "r"));
  const content = await fh.readFile("utf-8");
  return content;
  // [Symbol.asyncDispose]() is called automatically here — even if an error is thrown
}
```

### Database Connection Pool Example

```typescript
class DBConnection {
  constructor(private pool: Pool) {}

  async query(sql: string) {
    return this.pool.query(sql);
  }

  [Symbol.dispose]() {
    this.pool.release();
  }
}

function getConnection(pool: Pool): DBConnection {
  return new DBConnection(pool);
}

function processUserData(pool: Pool) {
  using conn = getConnection(pool);
  const users = conn.query("SELECT * FROM users");
  // conn is released at end of scope, no try/finally needed
  return users;
}
```

### tsconfig for `using`

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "ESNext.Disposable"]
  }
}
```

---

## TypeScript 5.3: Import Attributes and Narrowing Improvements

### Import Attributes (formerly Import Assertions)

TypeScript 5.3 adopted the updated [Import Attributes proposal](https://github.com/tc39/proposal-import-attributes) syntax (`with` instead of `assert`):

```typescript
// Old syntax (import assertions — still works but deprecated)
import data from "./config.json" assert { type: "json" };

// New syntax (import attributes)
import data from "./config.json" with { type: "json" };

// Dynamic import with attributes
const config = await import("./config.json", { with: { type: "json" } });
```

This matters for bundlers like Vite and build tools that use module type information to handle non-JavaScript assets correctly.

### `[Symbol.hasInstance]` Narrowing

TypeScript 5.3 improved narrowing through `instanceof` checks where `[Symbol.hasInstance]` is defined:

```typescript
class Range {
  constructor(public start: number, public end: number) {}

  static [Symbol.hasInstance](value: unknown): value is Range {
    return (
      typeof value === "object" &&
      value !== null &&
      "start" in value &&
      "end" in value
    );
  }
}

function processRange(value: unknown) {
  if (value instanceof Range) {
    // TypeScript now knows: value is Range
    console.log(value.start, value.end);
  }
}
```

### `switch(true)` Narrowing

TypeScript 5.3 also enabled narrowing inside `switch(true)` patterns, a common idiom in functional-style code:

```typescript
function classify(n: number): string {
  switch (true) {
    case n < 0:
      return "negative"; // TypeScript knows n < 0 here
    case n === 0:
      return "zero";
    case n > 0:
      return "positive";
    default:
      return "unknown";
  }
}
```

---

## TypeScript 5.4: `NoInfer<T>` Utility Type and Preserved Narrowing in Closures

### `NoInfer<T>`

When TypeScript infers a generic type from multiple sites, it unifies them. This sometimes leads to the inferred type being wider than intended. `NoInfer<T>` blocks a site from contributing to inference:

```typescript
// Problem: TypeScript infers T as string from both "apple" and "cherry"
function createStore<T>(initial: T, fallback: T): { get: () => T } {
  // ...
}

// Both args drive inference — TypeScript picks "apple" | "cherry"
const store = createStore("apple", "cherry");

// Solution: use NoInfer on the fallback to prevent it from widening T
function createStoreBetter<T>(initial: T, fallback: NoInfer<T>): { get: () => T } {
  // ...
}

// Now T is inferred only from `initial` — fallback must match that type
const good = createStoreBetter("apple", "apple"); // OK
const bad  = createStoreBetter("apple", "cherry"); // Error: "cherry" not assignable to "apple"
```

### Real-World Pattern: Default Values in Generic Functions

```typescript
function withDefault<T>(values: T[], defaultValue: NoInfer<T>): T[] {
  return values.length > 0 ? values : [defaultValue];
}

// T inferred as number from [1, 2, 3]
// defaultValue must be number — can't pass "none" here
const nums = withDefault([1, 2, 3], 0);       // OK
const fail = withDefault([1, 2, 3], "none");  // Error: string not assignable to number
```

### Preserved Narrowing in Closures

Before 5.4, TypeScript would forget type narrowings from the outer scope when entering a closure, even if the narrowed variable was never reassigned. TypeScript 5.4 tracks this correctly:

```typescript
function processValue(value: string | null) {
  if (value === null) return;

  // Before 5.4: TypeScript sometimes forgot value was narrowed to string inside the callback
  const callback = () => {
    console.log(value.toUpperCase()); // Now always safe — no more false errors
  };

  setTimeout(callback, 100);
}
```

The compiler now checks whether a variable could have been reassigned between the narrowing check and the closure's creation. If it can't, the narrowing is preserved.

---

## TypeScript 5.5: Inferred Type Predicates and Regex Syntax Checking

### Inferred Type Predicates

This is arguably the most impactful quality-of-life improvement in the entire 5.x series. Previously, filter callbacks required explicit type predicates:

```typescript
const values = ["hello", null, "world", undefined, "!"];

// Before 5.5 — TypeScript couldn't infer the type predicate
const strings = values.filter((v) => v !== null && v !== undefined);
// strings: (string | null | undefined)[] — STILL includes null!

// You had to write this explicitly:
const strings2 = values.filter((v): v is string => v !== null && v !== undefined);
// strings2: string[]
```

TypeScript 5.5 infers these predicates automatically:

```typescript
const values = ["hello", null, "world", undefined, "!"];

// TypeScript 5.5: automatically infers (v): v is string
const strings = values.filter((v) => v !== null && v !== undefined);
// strings: string[]  ✓ No explicit type predicate needed!
```

This works for any function whose body provably narrows a type:

```typescript
function isError(value: unknown): value is Error {
  // TypeScript 5.5 infers this return type automatically
  return value instanceof Error;
}

const results: Array<Error | string> = [new Error("oops"), "ok", new Error("bad")];
const errors = results.filter(isError);
// errors: Error[]
```

### Regex Syntax Checking

TypeScript 5.5 added static analysis of regex literals, catching syntax errors that would previously only fail at runtime:

```typescript
// Unclosed group — caught at compile time
const bad1 = /foo(bar/;   // Error: Unterminated group

// Invalid backreference
const bad2 = /\1(foo)/;   // Error: Backreference refers to a group that does not exist

// Invalid escape in non-unicode mode
const bad3 = /\p{Letter}/; // Error: Unicode property escapes require 'u' flag

// Valid
const good = /^https?:\/\/[\w-]+(\.[\w-]+)+/;
```

This catches bugs that previously survived code review and only appeared at runtime when a problematic input hit the regex.

---

## Migration Tips and `tsconfig` Updates

### Migrating to New Decorators

1. Remove `"experimentalDecorators": true` from `tsconfig.json` (or keep it if you still need legacy decorator libraries).
2. The new decorators are enabled by default in TypeScript 5.0+ without any flag.
3. If you use `emitDecoratorMetadata: true`, note that it **only works with legacy decorators** — the new decorator system doesn't emit metadata automatically.

### Recommended 5.5 `tsconfig.json`

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "lib": ["ES2022", "ESNext.Disposable", "DOM"],
    "strict": true,
    "exactOptionalPropertyTypes": true,
    "noUncheckedIndexedAccess": true,
    "verbatimModuleSyntax": true
  }
}
```

Key additions:
- `"lib": ["ESNext.Disposable"]` — enables `Symbol.dispose` / `Symbol.asyncDispose` types for the `using` keyword.
- `"verbatimModuleSyntax": true` — ensures `import type` is used for type-only imports (replaces `importsNotUsedAsValues`).
- `"noUncheckedIndexedAccess": true` — array indexing returns `T | undefined` instead of `T`, catching off-by-one bugs.

### Incremental Adoption

You don't have to adopt everything at once. The most impactful changes by category:

| Category | Feature | Effort | Impact |
|---|---|---|---|
| Type safety | `NoInfer<T>` | Low | High — fix subtle inference bugs |
| Code quality | Inferred type predicates | Zero | High — `.filter()` finally works |
| Resource management | `using` / `await using` | Medium | High — cleaner async cleanup |
| Decorators | New ECMAScript decorators | High | Medium — only if you use them |
| Regex safety | Syntax checking | Zero | Medium — catches runtime crashes |

---

## Real-World Patterns Using New Features

### Pattern 1: Type-Safe Event Emitter with `const` Type Params

```typescript
type EventMap = Record<string, unknown>;

function createEmitter<const Events extends EventMap>() {
  const listeners = new Map<keyof Events, Set<Function>>();

  return {
    on<K extends keyof Events>(event: K, handler: (data: Events[K]) => void) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event)!.add(handler);
    },
    emit<K extends keyof Events>(event: K, data: Events[K]) {
      listeners.get(event)?.forEach((fn) => fn(data));
    },
  };
}

const emitter = createEmitter<{
  userLogin: { userId: string; timestamp: number };
  pageView: { path: string };
}>();

emitter.on("userLogin", (data) => {
  // data is fully typed: { userId: string; timestamp: number }
  console.log(data.userId);
});

emitter.emit("userLogin", { userId: "u123", timestamp: Date.now() });
emitter.emit("pageView", { path: "/home" });
```

### Pattern 2: Disposable Logger with `using`

```typescript
class Logger {
  private logs: string[] = [];
  private label: string;

  constructor(label: string) {
    this.label = label;
    console.log(`[${label}] Logger started`);
  }

  log(message: string) {
    this.logs.push(`${new Date().toISOString()} ${message}`);
  }

  [Symbol.dispose]() {
    // Flush logs on scope exit
    const output = this.logs.join("\n");
    fs.writeFileSync(`${this.label}.log`, output);
    console.log(`[${this.label}] Flushed ${this.logs.length} log entries`);
  }
}

function handleRequest(req: Request) {
  using logger = new Logger(`request-${req.id}`);
  logger.log("Processing started");

  try {
    processRequest(req);
    logger.log("Processing complete");
  } catch (e) {
    logger.log(`Error: ${e}`);
    throw e;
  }
  // logger.flush() is called automatically — even if an error is thrown
}
```

### Pattern 3: Filter Pipeline with Inferred Predicates (5.5)

```typescript
interface User {
  id: string;
  email: string | null;
  age: number | null;
  role: "admin" | "user" | null;
}

const users: User[] = [
  { id: "1", email: "alice@example.com", age: 30, role: "admin" },
  { id: "2", email: null, age: 25, role: "user" },
  { id: "3", email: "bob@example.com", age: null, role: null },
];

// TypeScript 5.5 infers all these as type predicates automatically
const withEmail = users.filter((u) => u.email !== null);
// withEmail[0].email is string, not string | null

const admins = users.filter((u) => u.role === "admin");
// admins[0].role is "admin", not "admin" | "user" | null

const complete = users.filter(
  (u): u is User & { email: string; age: number; role: "admin" | "user" } =>
    u.email !== null && u.age !== null && u.role !== null
);
```

---

## Conclusion

TypeScript 5.x has been a sustained push toward making the type system match how developers actually write JavaScript. The new decorator system aligns with the ECMAScript standard. The `using` keyword finally gives JavaScript proper structured resource management. Inferred type predicates fix one of the most common type-system papercuts. Regex syntax checking catches bugs before they reach production.

The migration path is gentle — most features are additive and opt-in. Start with the zero-effort wins: update your TypeScript version, let `.filter()` calls benefit from inferred predicates automatically, and let the compiler catch your regex syntax errors. Then, when you have time, explore `using` for your resource-heavy code and `NoInfer` for your utility function libraries.

TypeScript 5.5 is a significantly better language than 5.0, and the upgrade from any 4.x baseline is now easier and more rewarding than ever.

---

*Wilson Xu is a full-stack engineer who writes about TypeScript, Node.js, and developer tooling. He maintains several open-source CLI tools on npm.*
