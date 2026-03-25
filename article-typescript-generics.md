# Mastering TypeScript Generics: Real-World Patterns

TypeScript generics are one of the most powerful features in the language, yet many developers use only the surface-level functionality — a `<T>` here, an `Array<string>` there. The real power emerges when you combine generic constraints, conditional types, the `infer` keyword, mapped types, and template literal types into patterns that make your code both flexible and iron-clad at compile time.

This article moves beyond the basics. We'll build real utilities you can drop into production code today, and by the end you'll think in generics rather than around them.

---

## Why Generics Matter in Production Code

Before diving in, let's be honest about the problem generics solve. Without them, you face a choice: use `any` and lose all type safety, or write dozens of overloaded function signatures for each possible type. Generics give you a third option — write the logic once, parameterize the types, and let TypeScript verify correctness at every call site.

Consider a simple cache utility:

```typescript
// Without generics: unsafe
function getOrSet(cache: Map<string, any>, key: string, factory: () => any): any {
  if (!cache.has(key)) cache.set(key, factory());
  return cache.get(key);
}

// With generics: type-safe, no casting needed
function getOrSet<T>(cache: Map<string, T>, key: string, factory: () => T): T {
  if (!cache.has(key)) cache.set(key, factory());
  return cache.get(key)!;
}

const userCache = new Map<string, User>();
const user = getOrSet(userCache, "u1", () => fetchUser("u1"));
// user is typed as User — no assertion needed
```

The generic version is the same complexity but provides full downstream type inference. That's the promise of generics done right.

---

## Generic Constraints: The Foundation

Generic constraints let you tell TypeScript what a type parameter must look like. The `extends` keyword is your primary tool here.

### Basic Constraints

```typescript
// T must have a length property
function longest<T extends { length: number }>(a: T, b: T): T {
  return a.length >= b.length ? a : b;
}

longest("hello", "world");        // works: strings have .length
longest([1, 2, 3], [1, 2]);       // works: arrays have .length
longest({ length: 5 }, { length: 3 }); // works: object has .length
// longest(10, 20);               // Error: number has no .length
```

### Keyof Constraints

One of the most common constraint patterns is using `keyof` to ensure a string parameter is a valid property name:

```typescript
function getProperty<T, K extends keyof T>(obj: T, key: K): T[K] {
  return obj[key];
}

const config = { host: "localhost", port: 5432, debug: true };

const host = getProperty(config, "host");   // typed as string
const port = getProperty(config, "port");   // typed as number
// getProperty(config, "missing");          // Error: not a key of config
```

This pattern is the backbone of many utility libraries. Let's build something more practical — a deep property accessor with dot-notation paths:

```typescript
type DeepKeys<T, Prefix extends string = ""> = {
  [K in keyof T & string]: T[K] extends object
    ? `${Prefix}${K}` | DeepKeys<T[K], `${Prefix}${K}.`>
    : `${Prefix}${K}`;
}[keyof T & string];

type DeepValue<T, Path extends string> =
  Path extends `${infer Key}.${infer Rest}`
    ? Key extends keyof T
      ? DeepValue<T[Key], Rest>
      : never
    : Path extends keyof T
      ? T[Path]
      : never;

function deepGet<T extends object, P extends DeepKeys<T>>(
  obj: T,
  path: P
): DeepValue<T, P> {
  return path.split(".").reduce((acc: any, key) => acc?.[key], obj);
}

const data = {
  user: {
    profile: {
      name: "Alice",
      age: 30
    },
    role: "admin"
  }
};

const name = deepGet(data, "user.profile.name"); // typed as string
const age  = deepGet(data, "user.profile.age");  // typed as number
const role = deepGet(data, "user.role");          // typed as string
// deepGet(data, "user.profile.missing");         // Error: invalid path
```

This is genuinely useful and demonstrates how template literal types (covered later) combine with constraints.

---

## Conditional Types: Branching at the Type Level

Conditional types let TypeScript make decisions about types, similar to ternary expressions in JavaScript but operating purely at compile time.

### The Basic Form

```typescript
type IsString<T> = T extends string ? true : false;

type A = IsString<"hello">;  // true
type B = IsString<42>;       // false
type C = IsString<string>;   // true
```

### Distributive Conditional Types

When a conditional type's checked type is a naked type parameter, it distributes over union types automatically:

```typescript
type ToArray<T> = T extends any ? T[] : never;

type StringOrNumberArray = ToArray<string | number>;
// Result: string[] | number[]
// NOT: (string | number)[]
```

This distribution is powerful for extracting or filtering union members:

```typescript
// Extract members of a union that extend a type
type Extract<T, U> = T extends U ? T : never;

// Exclude members of a union that extend a type
type Exclude<T, U> = T extends U ? never : T;

type Status = "pending" | "active" | "inactive" | "deleted";
type ActiveStatuses = Extract<Status, "pending" | "active">;
// "pending" | "active"

type NonDeleted = Exclude<Status, "deleted">;
// "pending" | "active" | "inactive"
```

To prevent distribution when you don't want it, wrap the type in a tuple:

```typescript
type NoDistribute<T> = [T] extends [any] ? T[] : never;
type Wrapped = NoDistribute<string | number>;
// Result: (string | number)[]  — no distribution
```

### Practical Example: Safe Promise Unwrapping

```typescript
type Awaited<T> =
  T extends null | undefined ? T :
  T extends object & { then(onfulfilled: infer F, ...args: any[]): any }
    ? F extends (value: infer V, ...args: any[]) => any
      ? Awaited<V>
      : never
    : T;

async function fetchData(): Promise<{ id: number; name: string }> {
  return { id: 1, name: "Alice" };
}

type FetchResult = Awaited<ReturnType<typeof fetchData>>;
// { id: number; name: string }
```

Note: TypeScript 4.5+ ships a built-in `Awaited<T>` — but understanding the implementation makes you a better TypeScript developer.

---

## The `infer` Keyword: Type-Level Pattern Matching

`infer` is the secret sauce of advanced TypeScript. It lets you capture a type within a conditional type's pattern, similar to a capture group in regex.

### Extracting Function Parameter and Return Types

```typescript
type Parameters<T extends (...args: any[]) => any> =
  T extends (...args: infer P) => any ? P : never;

type ReturnType<T extends (...args: any[]) => any> =
  T extends (...args: any[]) => infer R ? R : never;

function createUser(name: string, age: number, role: "admin" | "user"): User {
  return { name, age, role };
}

type CreateUserParams = Parameters<typeof createUser>;
// [name: string, age: number, role: "admin" | "user"]

type CreateUserReturn = ReturnType<typeof createUser>;
// User
```

### Extracting Array Element Types

```typescript
type ElementType<T> = T extends (infer E)[] ? E : never;

type StringElement = ElementType<string[]>;   // string
type NumberElement = ElementType<number[]>;   // number
type MixedElement  = ElementType<(string | boolean)[]>; // string | boolean
```

### Extracting Promise Values

```typescript
type UnwrapPromise<T> = T extends Promise<infer V> ? UnwrapPromise<V> : T;

type Depth1 = UnwrapPromise<Promise<string>>;           // string
type Depth2 = UnwrapPromise<Promise<Promise<number>>>;  // number
```

### Real-World Pattern: Zod-style Schema Inference

Here's the pattern Zod uses to make `z.infer<typeof schema>` work:

```typescript
class Schema<T> {
  private _type!: T; // phantom type — never used at runtime
  parse(input: unknown): T { return input as T; }
}

type InferSchema<S extends Schema<any>> =
  S extends Schema<infer T> ? T : never;

const userSchema = new Schema<{ id: number; name: string; email: string }>();

type User = InferSchema<typeof userSchema>;
// { id: number; name: string; email: string }

// Compose schemas using infer:
function nullable<T>(schema: Schema<T>): Schema<T | null> {
  return new Schema<T | null>();
}

const maybeUser = nullable(userSchema);
type MaybeUser = InferSchema<typeof maybeUser>;
// { id: number; name: string; email: string } | null
```

---

## Mapped Types: Transforming Type Shapes

Mapped types let you create new types by iterating over the keys of an existing type and transforming each property.

### The Basic Syntax

```typescript
type Readonly<T> = {
  readonly [K in keyof T]: T[K];
};

type Partial<T> = {
  [K in keyof T]?: T[K];
};

type Required<T> = {
  [K in keyof T]-?: T[K]; // -? removes optional modifier
};
```

### Key Remapping with `as`

TypeScript 4.1 introduced key remapping in mapped types, enabling powerful transformations:

```typescript
// Add a prefix to all keys
type Prefixed<T, Prefix extends string> = {
  [K in keyof T as `${Prefix}${Capitalize<string & K>}`]: T[K];
};

type Config = { host: string; port: number; debug: boolean };
type EnvConfig = Prefixed<Config, "APP_">;
// { APP_Host: string; APP_Port: number; APP_Debug: boolean }
```

### Filtering Keys via Mapped Types

You can filter out keys by mapping to `never`:

```typescript
type PickByValue<T, ValueType> = {
  [K in keyof T as T[K] extends ValueType ? K : never]: T[K];
};

type StringFields<T> = PickByValue<T, string>;

interface Product {
  id: number;
  name: string;
  description: string;
  price: number;
  category: string;
}

type ProductStringFields = StringFields<Product>;
// { name: string; description: string; category: string }
```

### Building an Event Map

Here's a production-worthy pattern for typed event emitters:

```typescript
type EventMap = {
  "user:created": { id: string; name: string };
  "user:deleted": { id: string };
  "order:placed": { orderId: string; total: number };
};

type EventHandler<T> = (payload: T) => void | Promise<void>;

class TypedEventEmitter {
  private handlers: {
    [K in keyof EventMap]?: Set<EventHandler<EventMap[K]>>;
  } = {};

  on<K extends keyof EventMap>(event: K, handler: EventHandler<EventMap[K]>): void {
    if (!this.handlers[event]) {
      this.handlers[event] = new Set() as any;
    }
    (this.handlers[event] as Set<EventHandler<EventMap[K]>>).add(handler);
  }

  emit<K extends keyof EventMap>(event: K, payload: EventMap[K]): void {
    this.handlers[event]?.forEach(handler => handler(payload));
  }

  off<K extends keyof EventMap>(event: K, handler: EventHandler<EventMap[K]>): void {
    (this.handlers[event] as Set<EventHandler<EventMap[K]>> | undefined)?.delete(handler);
  }
}

const emitter = new TypedEventEmitter();

emitter.on("user:created", ({ id, name }) => {
  // id: string, name: string — fully typed
  console.log(`User created: ${name} (${id})`);
});

emitter.emit("user:created", { id: "u1", name: "Alice" }); // OK
// emitter.emit("user:created", { id: "u1" });             // Error: missing name
// emitter.emit("unknown:event", {});                      // Error: not in EventMap
```

---

## Practical Utility Types You Should Know

Let's build a library of utility types you'll actually reach for in real projects.

### DeepPartial

The built-in `Partial<T>` only goes one level deep. For nested objects:

```typescript
type DeepPartial<T> = T extends object
  ? { [K in keyof T]?: DeepPartial<T[K]> }
  : T;

interface AppConfig {
  database: {
    host: string;
    port: number;
    credentials: {
      username: string;
      password: string;
    };
  };
  server: {
    port: number;
    ssl: boolean;
  };
}

function mergeConfig(base: AppConfig, overrides: DeepPartial<AppConfig>): AppConfig {
  return deepMerge(base, overrides);
}

mergeConfig(defaultConfig, {
  database: { port: 5433 }  // Only override what you need
});
```

### Overwrite / Merge

```typescript
type Overwrite<T, U> = Omit<T, keyof U> & U;

interface BaseEntity {
  id: number;
  createdAt: Date;
  updatedAt: Date;
}

// Override id to be a string UUID in a specific entity
type UserEntity = Overwrite<BaseEntity, { id: string }>;
// { id: string; createdAt: Date; updatedAt: Date }
```

### ValueOf

```typescript
type ValueOf<T> = T[keyof T];

const HttpStatus = {
  OK: 200,
  CREATED: 201,
  NOT_FOUND: 404,
  INTERNAL_ERROR: 500,
} as const;

type StatusCode = ValueOf<typeof HttpStatus>; // 200 | 201 | 404 | 500

function handleResponse(status: StatusCode): string {
  switch (status) {
    case 200: return "Success";
    case 201: return "Created";
    case 404: return "Not Found";
    case 500: return "Server Error";
  }
}
```

### StrictOmit

TypeScript's built-in `Omit<T, K>` accepts any string for `K`, even if it's not a key of `T`. This is a footgun:

```typescript
// Built-in Omit — no error even though "notAKey" doesn't exist
type Bad = Omit<{ id: number; name: string }, "notAKey">;

// StrictOmit — requires K to be an actual key of T
type StrictOmit<T, K extends keyof T> = Omit<T, K>;

// type Bad2 = StrictOmit<{ id: number; name: string }, "notAKey">; // Error!
type Good = StrictOmit<{ id: number; name: string }, "id">;
// { name: string }
```

---

## Template Literal Types: String-Level Type Safety

Template literal types, introduced in TypeScript 4.1, let you construct and parse string types at compile time.

### Basic Template Literals

```typescript
type EventName<T extends string> = `on${Capitalize<T>}`;

type ClickHandler  = EventName<"click">;   // "onClick"
type ChangeHandler = EventName<"change">; // "onChange"

// Create React-style event props
type ReactEventProps<Events extends string> = {
  [K in Events as `on${Capitalize<K>}`]?: (event: Event) => void;
};

type ButtonProps = ReactEventProps<"click" | "focus" | "blur">;
// { onClick?: (event: Event) => void; onFocus?: ...; onBlur?: ... }
```

### Parsing URL Route Parameters

```typescript
type ExtractRouteParams<T extends string> =
  T extends `${string}:${infer Param}/${infer Rest}`
    ? Param | ExtractRouteParams<`/${Rest}`>
    : T extends `${string}:${infer Param}`
      ? Param
      : never;

type RouteParams<T extends string> = {
  [K in ExtractRouteParams<T>]: string;
};

function createRoute<T extends string>(
  pattern: T,
  handler: (params: RouteParams<T>, req: Request) => Response
) {
  return { pattern, handler };
}

const userPostRoute = createRoute(
  "/users/:userId/posts/:postId",
  ({ userId, postId }) => {
    // userId: string, postId: string — extracted from the URL pattern
    return new Response(`User ${userId}, Post ${postId}`);
  }
);
```

### CSS-in-TS: Type-Safe Style Values

```typescript
type CSSLength =
  | `${number}px`
  | `${number}rem`
  | `${number}em`
  | `${number}%`
  | `${number}vh`
  | `${number}vw`
  | "auto"
  | "0";

type CSSColor =
  | `#${string}`
  | `rgb(${number}, ${number}, ${number})`
  | `rgba(${number}, ${number}, ${number}, ${number})`;

interface TypedCSSProperties {
  width?: CSSLength;
  height?: CSSLength;
  color?: CSSColor;
  backgroundColor?: CSSColor;
  margin?: CSSLength;
  padding?: CSSLength;
}

const styles: TypedCSSProperties = {
  width: "100px",              // OK
  height: "2rem",              // OK
  color: "#ff6b6b",            // OK
  backgroundColor: "rgb(255, 107, 107)", // OK
  // width: "100",             // Error: not a valid CSSLength
  // color: "red",             // Error: use #hex or rgb()
};
```

---

## Putting It All Together: A Type-Safe API Client

Let's build something real that uses everything we've covered — constraints, conditional types, `infer`, mapped types, and template literals:

```typescript
// Define the API schema using template literal keys
type APISchema = {
  "GET /users": {
    query: { page?: number; limit?: number; search?: string };
    response: { data: User[]; total: number; page: number };
  };
  "GET /users/:id": {
    params: { id: string };
    response: User;
  };
  "POST /users": {
    body: { name: string; email: string; role: "admin" | "user" };
    response: User;
  };
  "PUT /users/:id": {
    params: { id: string };
    body: Partial<{ name: string; email: string; role: "admin" | "user" }>;
    response: User;
  };
  "DELETE /users/:id": {
    params: { id: string };
    response: { success: boolean };
  };
};

type Endpoint = keyof APISchema;

// Infer what options are required for each endpoint
type RequestConfig<E extends Endpoint> =
  (APISchema[E] extends { params: infer P } ? { params: P } : {}) &
  (APISchema[E] extends { body: infer B }   ? { body: B }   : {}) &
  (APISchema[E] extends { query: infer Q }  ? { query?: Q } : {});

type ResponseFor<E extends Endpoint> = APISchema[E]["response"];

class APIClient {
  constructor(private baseUrl: string) {}

  async call<E extends Endpoint>(
    endpoint: E,
    config: RequestConfig<E>
  ): Promise<ResponseFor<E>> {
    const [method, rawPath] = (endpoint as string).split(" ");
    const { params, body, query } = config as any;

    // Replace path parameters
    const path = params
      ? Object.entries(params).reduce(
          (p, [k, v]) => p.replace(`:${k}`, String(v)),
          rawPath
        )
      : rawPath;

    // Build query string
    const qs = query
      ? "?" + new URLSearchParams(
          Object.fromEntries(
            Object.entries(query)
              .filter(([, v]) => v !== undefined)
              .map(([k, v]) => [k, String(v)])
          )
        ).toString()
      : "";

    const response = await fetch(`${this.baseUrl}${path}${qs}`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });

    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  }
}

// Usage — fully type-safe, no assertions needed
const api = new APIClient("https://api.example.com");

const { data: users, total } = await api.call("GET /users", {
  query: { page: 1, limit: 10 }
});
// users: User[], total: number

const user = await api.call("GET /users/:id", {
  params: { id: "user-123" }
});
// user: User

const created = await api.call("POST /users", {
  body: { name: "Alice", email: "alice@example.com", role: "admin" }
});
// created: User

// api.call("POST /users", { body: { name: "Alice" } }); 
// Error: missing required 'email' and 'role'
```

---

## Performance and Compiler Considerations

Advanced TypeScript generics can slow down compilation. Here are practical tips:

**Avoid deeply recursive conditional types where possible.** TypeScript has a recursion limit. If you hit "Type instantiation is excessively deep," consider a different approach or use `// @ts-expect-error` with a comment explaining why it's safe.

**Use `interface` for object shapes when they're stable.** TypeScript caches interface lookups more aggressively than computed type aliases.

**Keep type parameters constrained.** Unconstrained `<T>` parameters create larger sets of possible type combinations than `<T extends object>`. Constraints reduce the search space.

**Use project references for large codebases.** TypeScript's `--incremental` flag and project references (`references` in `tsconfig.json`) allow the compiler to cache type information across builds, dramatically speeding up rebuilds.

```json
// tsconfig.json — enable incremental compilation
{
  "compilerOptions": {
    "incremental": true,
    "tsBuildInfoFile": ".tsbuildinfo"
  }
}
```

---

## Key Takeaways

TypeScript generics at their full potential form a type-level programming language layered on top of JavaScript. The patterns covered here — generic constraints with `keyof`, conditional types with `infer`, mapped types with key remapping, and template literal types — give you a complete toolkit for building APIs that are impossible to misuse at compile time.

The investment pays off in real teams. When a new developer calls `api.call("GET /users/:id", {})` and the compiler immediately tells them they're missing `{ params: { id: string } }`, that's a bug that never reaches staging. That's the real value proposition: not just catching bugs, but making the wrong thing unrepresentable.

Start with one pattern from this article and apply it to your current project. The type-level intuition follows naturally.
