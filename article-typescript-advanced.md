# Advanced TypeScript Patterns You're Not Using Yet

*TypeScript has evolved far beyond simple type annotations. These six patterns — template literal types, the `infer` keyword, discriminated unions, branded types, the builder pattern with generics, and the `satisfies` operator — will fundamentally change how you model your domain and catch bugs at compile time.*

---

Most TypeScript developers reach a comfortable plateau. They annotate function parameters, define interfaces for API responses, maybe add a generic here and there. The code compiles, the editor stops complaining, and that feels like enough.

But TypeScript's type system is a full programming language in itself — a purely functional, Turing-complete language that runs entirely at compile time. The patterns in this article exploit that power to catch entire categories of bugs before a single line executes, to encode business rules directly into the type system, and to make illegal states literally unrepresentable.

These are not academic curiosities. Each pattern comes from real production codebases dealing with real problems.

---

## 1. Template Literal Types: Stringing Types Together

Template literal types, introduced in TypeScript 4.1, bring JavaScript's template literal syntax to the type level. They let you construct new string types by combining existing ones — and the implications are surprisingly deep.

### The Basic Idea

```typescript
type EventName = "click" | "focus" | "blur";
type HandlerName = `on${Capitalize<EventName>}`;
// Result: "onClick" | "onFocus" | "onBlur"
```

This is already useful for deriving consistent naming conventions across a codebase. But the real power emerges when you combine template literals with mapped types to generate entire APIs.

### Building a Type-Safe Event System

Imagine a real-time analytics SDK that must emit typed events. Without template literals, you'd either write out every handler manually (fragile and tedious) or accept `string` (loses all safety). Template literals give you a third option:

```typescript
type DomainEvents = {
  "user:login": { userId: string; timestamp: number };
  "user:logout": { userId: string; sessionDuration: number };
  "order:placed": { orderId: string; total: number; items: string[] };
  "order:cancelled": { orderId: string; reason: string };
};

type EventMap = {
  [K in keyof DomainEvents as `on${Capitalize<string & K>}`]: (
    payload: DomainEvents[K]
  ) => void;
};

// EventMap is now:
// {
//   "onUser:login": (payload: { userId: string; timestamp: number }) => void;
//   "onUser:logout": (payload: { userId: string; sessionDuration: number }) => void;
//   "onOrder:placed": (payload: { orderId: string; total: number; items: string[] }) => void;
//   "onOrder:cancelled": (payload: { orderId: string; reason: string }) => void;
// }

class AnalyticsSDK implements Partial<EventMap> {
  "onOrder:placed"(payload: DomainEvents["order:placed"]) {
    console.log(`Order ${payload.orderId} placed for $${payload.total}`);
  }
}
```

### CSS Property Generation

A more immediately practical use: building type-safe utility class generators for CSS-in-JS systems.

```typescript
type SpacingScale = 0 | 1 | 2 | 4 | 8 | 16 | 32;
type SpacingSide = "t" | "r" | "b" | "l" | "x" | "y" | "";
type SpacingType = "m" | "p";

type SpacingClass = `${SpacingType}${SpacingSide}-${SpacingScale}`;
// "m-0" | "m-1" | "mt-0" | "px-8" | "py-16" ... (hundreds of valid classes)

function applySpacing(element: HTMLElement, classes: SpacingClass[]): void {
  element.className = classes.join(" ");
}

applySpacing(document.body, ["px-8", "py-4", "mt-0"]); // OK
applySpacing(document.body, ["px-3"]); // ERROR: 3 is not in SpacingScale
```

Template literal types enforce design system constraints at the type level — no runtime validation needed.

---

## 2. The `infer` Keyword: Extracting Types from Types

The `infer` keyword is TypeScript's mechanism for pattern-matching on types. It appears inside conditional types and lets you "capture" a piece of a type for later use.

### Unwrapping Nested Types

The canonical example is `ReturnType<T>`, which TypeScript ships as a built-in:

```typescript
type ReturnType<T extends (...args: any) => any> =
  T extends (...args: any) => infer R ? R : never;
```

Read this as: "If T is a function type, capture its return type as R and return R; otherwise return never."

But `infer` goes much deeper. Here is a pattern for extracting the type of the first element in a tuple:

```typescript
type Head<T extends any[]> = T extends [infer First, ...any[]] ? First : never;

type H1 = Head<[string, number, boolean]>; // string
type H2 = Head<[]>;                        // never
```

And the tail (everything after the first element):

```typescript
type Tail<T extends any[]> = T extends [any, ...infer Rest] ? Rest : never;

type T1 = Tail<[string, number, boolean]>; // [number, boolean]
```

### Real Production Use: Inferring API Response Shapes

Consider a typed API client that wraps `fetch`. You want calling code to receive the exact response shape without repeating it everywhere:

```typescript
type ApiEndpoints = {
  "/users": { id: string; name: string; email: string }[];
  "/users/:id": { id: string; name: string; email: string; createdAt: string };
  "/orders": { id: string; status: "pending" | "shipped" | "delivered" }[];
};

type InferResponse<T extends keyof ApiEndpoints> = ApiEndpoints[T];

async function apiFetch<T extends keyof ApiEndpoints>(
  endpoint: T
): Promise<InferResponse<T>> {
  const response = await fetch(endpoint);
  return response.json() as InferResponse<T>;
}

// TypeScript knows users is { id, name, email }[]
const users = await apiFetch("/users");

// TypeScript knows order is { id, status }[]
const orders = await apiFetch("/orders");
```

### Inferring from Recursive Types

Here is a more advanced use — flattening deeply nested arrays at the type level:

```typescript
type DeepFlatten<T> = T extends (infer Item)[]
  ? Item extends any[]
    ? DeepFlatten<Item>
    : Item
  : T;

type Nested = number[][][];
type Flat = DeepFlatten<Nested>; // number
```

This kind of recursive `infer` usage lets you model complex data transformations that actually happen at runtime, giving you correct types without manual annotation.

---

## 3. Discriminated Unions: Making Illegal States Unrepresentable

Discriminated unions are one of TypeScript's most powerful tools for domain modeling. The core idea: when a value can be in multiple states, use a literal type field (the discriminant) to distinguish them, and put state-specific data only in the variants where it makes sense.

### The Problem with Optional Fields

Here is a pattern you see constantly in real codebases:

```typescript
// BAD: multiple fields that may or may not be defined together
interface ApiState {
  isLoading: boolean;
  data?: User[];
  error?: Error;
}
```

This permits logically impossible states: `isLoading: true` with `data` set, or both `data` and `error` set simultaneously. The type system cannot help you here because it cannot know which combinations are valid.

### The Discriminated Union Solution

```typescript
// GOOD: each state is a separate type
type ApiState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; data: User[] }
  | { status: "error"; error: Error };

function renderApiState(state: ApiState): string {
  switch (state.status) {
    case "idle":
      return "Ready to fetch";
    case "loading":
      return "Loading...";
    case "success":
      // TypeScript KNOWS state.data exists here
      return `Loaded ${state.data.length} users`;
    case "error":
      // TypeScript KNOWS state.error exists here
      return `Error: ${state.error.message}`;
  }
}
```

The `switch` on `status` narrows the type in each branch. Accessing `state.data` in the `"loading"` branch is a compile error. Every state is explicit; no state combination is ambiguous.

### Real-World Example: A Payment Processing Pipeline

```typescript
type PaymentState =
  | { stage: "draft"; amount: number; currency: string }
  | { stage: "pending"; paymentId: string; amount: number }
  | { stage: "processing"; paymentId: string; processorRef: string }
  | { stage: "completed"; paymentId: string; receipt: string; completedAt: Date }
  | { stage: "failed"; paymentId: string; failureCode: string; retryable: boolean };

function transitionPayment(
  state: PaymentState,
  event:
    | { type: "SUBMIT" }
    | { type: "PROCESSOR_ACK"; processorRef: string }
    | { type: "SUCCESS"; receipt: string }
    | { type: "FAILURE"; failureCode: string; retryable: boolean }
): PaymentState {
  if (state.stage === "draft" && event.type === "SUBMIT") {
    return { stage: "pending", paymentId: crypto.randomUUID(), amount: state.amount };
  }
  if (state.stage === "pending" && event.type === "PROCESSOR_ACK") {
    return { stage: "processing", paymentId: state.paymentId, processorRef: event.processorRef };
  }
  if (state.stage === "processing" && event.type === "SUCCESS") {
    return {
      stage: "completed",
      paymentId: state.paymentId,
      receipt: event.receipt,
      completedAt: new Date(),
    };
  }
  if (state.stage === "processing" && event.type === "FAILURE") {
    return {
      stage: "failed",
      paymentId: state.paymentId,
      failureCode: event.failureCode,
      retryable: event.retryable,
    };
  }
  throw new Error(`Invalid transition: ${state.stage} + ${event.type}`);
}
```

Every valid transition is explicit. The type system prevents you from accessing `receipt` on a `failed` payment, or `failureCode` on a `completed` one. This is the kind of correctness that prevents entire classes of bugs.

---

## 4. Branded Types: Distinguishing Structurally Identical Values

TypeScript uses structural typing: if two types have the same shape, they are interchangeable. This is usually a feature, but sometimes it is a bug. Consider:

```typescript
function transferFunds(fromAccountId: string, toAccountId: string, amount: number): void {
  // ...
}

// These are both strings — TypeScript can't stop you from swapping them
transferFunds(toAccountId, fromAccountId, amount); // compiles fine, runtime disaster
```

Branded types solve this by attaching a phantom type tag to a primitive:

```typescript
type Brand<T, B extends string> = T & { readonly __brand: B };

type AccountId = Brand<string, "AccountId">;
type UserId = Brand<string, "UserId">;
type Amount = Brand<number, "Amount">;

function transferFunds(
  fromAccountId: AccountId,
  toAccountId: AccountId,
  amount: Amount
): void {
  // implementation
}

// Create branded values through validated constructors
function makeAccountId(raw: string): AccountId {
  if (!/^ACC-[0-9]{10}$/.test(raw)) {
    throw new Error(`Invalid account ID format: ${raw}`);
  }
  return raw as AccountId;
}

function makeAmount(raw: number): Amount {
  if (raw <= 0) throw new Error("Amount must be positive");
  if (!Number.isFinite(raw)) throw new Error("Amount must be finite");
  return raw as Amount;
}

const from = makeAccountId("ACC-0000000001");
const to = makeAccountId("ACC-0000000002");
const amount = makeAmount(500);

transferFunds(from, to, amount); // OK
transferFunds(to, from, amount); // Still compiles... but see note below
transferFunds(from, to, 500);    // ERROR: 500 is not Amount
```

The constructor functions are where validation lives. By the time you have a value of type `AccountId`, it has already passed validation. You cannot accidentally pass a raw `string` where an `AccountId` is expected. This pattern is sometimes called "parse, don't validate" — validate once at the boundary, carry the proof through the rest of the system in the type.

For distinguishing `fromAccountId` from `toAccountId`, you could go further:

```typescript
type SenderAccountId = Brand<string, "SenderAccountId">;
type RecipientAccountId = Brand<string, "RecipientAccountId">;
```

Now swapping them is a compile error. The level of granularity is up to you.

---

## 5. The Builder Pattern with Generics: Accumulating Type State

The builder pattern is common in object-oriented code, but TypeScript's generics let you do something that most languages cannot: accumulate type information as the builder is configured, so incomplete builders are literally unacceptable as function arguments.

### The Problem

A `QueryBuilder` without a table set should not be executable. A `RequestBuilder` without a URL should not be sendable. Most implementations handle this at runtime with error throws. We can handle it at compile time.

### Type-Level Accumulation

```typescript
// Track required fields at the type level
type QueryState = {
  table: string | undefined;
  conditions: string[];
  limit: number | undefined;
  orderBy: string | undefined;
};

type SetField<
  State extends QueryState,
  K extends keyof QueryState,
  V extends QueryState[K]
> = Omit<State, K> & { [P in K]: V };

class QueryBuilder<State extends QueryState = {
  table: undefined;
  conditions: [];
  limit: undefined;
  orderBy: undefined;
}> {
  private state: State;

  constructor(state: State) {
    this.state = state;
  }

  from<T extends string>(
    table: T
  ): QueryBuilder<SetField<State, "table", T>> {
    return new QueryBuilder({ ...this.state, table } as any);
  }

  where(condition: string): QueryBuilder<State & { conditions: string[] }> {
    return new QueryBuilder({
      ...this.state,
      conditions: [...(this.state.conditions ?? []), condition],
    } as any);
  }

  limitTo<N extends number>(
    n: N
  ): QueryBuilder<SetField<State, "limit", N>> {
    return new QueryBuilder({ ...this.state, limit: n } as any);
  }

  orderByField<F extends string>(
    field: F
  ): QueryBuilder<SetField<State, "orderBy", F>> {
    return new QueryBuilder({ ...this.state, orderBy: field } as any);
  }

  // Only callable when table is set (not undefined)
  build(
    this: QueryBuilder<State & { table: string }>
  ): string {
    const { table, conditions, limit, orderBy } = this.state as any;
    let query = `SELECT * FROM ${table}`;
    if (conditions.length > 0) query += ` WHERE ${conditions.join(" AND ")}`;
    if (orderBy) query += ` ORDER BY ${orderBy}`;
    if (limit !== undefined) query += ` LIMIT ${limit}`;
    return query;
  }
}

const query = new QueryBuilder({
  table: undefined,
  conditions: [],
  limit: undefined,
  orderBy: undefined,
})
  .from("users")
  .where("age > 18")
  .limitTo(50)
  .build(); // OK: table is set

const incomplete = new QueryBuilder({
  table: undefined,
  conditions: [],
  limit: undefined,
  orderBy: undefined,
});

incomplete.build(); // ERROR: 'table' is undefined, not string
```

The constraint on `build()` — `this: QueryBuilder<State & { table: string }>` — makes the method unavailable until `.from()` has been called. This is checked at compile time, not runtime.

---

## 6. The `satisfies` Operator: Validation Without Widening

The `satisfies` operator, introduced in TypeScript 4.9, solves a subtle problem that previously required awkward workarounds: validating that a value conforms to a type while preserving the value's more specific inferred type.

### The Problem with Type Annotations

When you annotate a variable with a type, TypeScript widens the inferred type to match:

```typescript
type Routes = Record<string, { path: string; component: string }>;

const routes: Routes = {
  home: { path: "/", component: "HomePage" },
  about: { path: "/about", component: "AboutPage" },
};

// routes.home.path is string (widened from "/")
// TypeScript can't autocomplete route keys
```

You get the validation but lose the specific literal types.

### `satisfies` Preserves Specificity

```typescript
const routes = {
  home: { path: "/", component: "HomePage" },
  about: { path: "/about", component: "AboutPage" },
  blog: { path: "/blog", component: "BlogPage" },
} satisfies Record<string, { path: string; component: string }>;

// routes.home.path is still "/" (literal type preserved)
// routes["nonexistent"] is a compile error
// Autocompletion works on route keys
```

### Real Production Example: Configuration Objects

This pattern shines in configuration-heavy code — think server config, feature flags, theming:

```typescript
type ThemeConfig = {
  colors: Record<string, string>;
  spacing: Record<string, number>;
  typography: {
    fontFamily: string;
    sizes: Record<string, number>;
  };
};

const theme = {
  colors: {
    primary: "#0070f3",
    secondary: "#7928ca",
    danger: "#ff0000",
    success: "#0070f3",
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 16,
    lg: 32,
    xl: 64,
  },
  typography: {
    fontFamily: "Inter, system-ui, sans-serif",
    sizes: {
      body: 16,
      heading: 32,
      caption: 12,
    },
  },
} satisfies ThemeConfig;

// theme.colors.primary is "#0070f3" (literal), not string
// theme.spacing.md is 16 (literal), not number
// theme.typography.sizes.heading is 32 (literal), not number

// This catches structural errors at the definition site:
const badTheme = {
  colors: { primary: 123 }, // ERROR: 123 is not string
  spacing: {},
  typography: { fontFamily: "sans-serif", sizes: {} },
} satisfies ThemeConfig;
```

Combining `satisfies` with `as const` gives you both validation and full literal inference:

```typescript
const routes = {
  home: "/",
  about: "/about",
  blog: "/blog",
} as const satisfies Record<string, string>;

type AppRoute = typeof routes[keyof typeof routes];
// "/\" | "/about" | "/blog"
```

Now `AppRoute` is a union of the actual path strings. Route-aware functions can accept only valid paths, and the compiler enforces this across the entire codebase.

---

## Putting It All Together: A Type-Safe HTTP Client

These patterns compound. Here is a sketch of how they might combine in a real production HTTP client:

```typescript
// Branded types for safety
type HttpUrl = Brand<string, "HttpUrl">;
type BearerToken = Brand<string, "BearerToken">;

// Discriminated union for response states
type HttpResponse<T> =
  | { status: "success"; data: T; statusCode: number }
  | { status: "error"; error: string; statusCode: number; retryable: boolean }
  | { status: "network-error"; message: string };

// Template literal types for endpoint names
type ApiVersion = "v1" | "v2";
type HttpMethod = "GET" | "POST" | "PUT" | "DELETE";
type EndpointKey = `${HttpMethod} /${ApiVersion}/${string}`;

// Builder with generic state accumulation
type ClientConfig = { url: HttpUrl | undefined; token: BearerToken | undefined };

class HttpClientBuilder<State extends ClientConfig = {
  url: undefined;
  token: undefined;
}> {
  private config: State;

  constructor(config: State) {
    this.config = config;
  }

  withUrl(url: string): HttpClientBuilder<State & { url: HttpUrl }> {
    if (!/^https?:\/\//.test(url)) throw new Error("Invalid URL");
    return new HttpClientBuilder({ ...this.config, url: url as HttpUrl });
  }

  withToken(token: string): HttpClientBuilder<State & { token: BearerToken }> {
    return new HttpClientBuilder({ ...this.config, token: token as BearerToken });
  }

  build(
    this: HttpClientBuilder<{ url: HttpUrl; token: BearerToken }>
  ) {
    const { url, token } = this.config as any;
    return {
      get: async <T>(path: string): Promise<HttpResponse<T>> => {
        // implementation
        const res = await fetch(`${url}${path}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) {
          return {
            status: "error",
            error: res.statusText,
            statusCode: res.status,
            retryable: res.status >= 500,
          };
        }
        return { status: "success", data: await res.json(), statusCode: res.status };
      },
    };
  }
}

// Usage
const client = new HttpClientBuilder({ url: undefined, token: undefined })
  .withUrl("https://api.example.com")
  .withToken("eyJ...")
  .build();

const result = await client.get<{ id: string; name: string }[]>("/users");

if (result.status === "success") {
  // TypeScript knows result.data is { id: string; name: string }[]
  console.log(result.data[0].name);
}
```

---

## Conclusion

These six patterns represent TypeScript working as it was designed to work: not as a thin annotation layer over JavaScript, but as a domain modeling tool that can encode correctness at compile time.

**Template literal types** let you derive string types automatically from your domain vocabulary, eliminating whole categories of naming inconsistency. **The `infer` keyword** lets you extract and transform types from complex structures, making type-level programming genuinely expressive. **Discriminated unions** make illegal states unrepresentable — if the type compiles, the state machine is valid. **Branded types** turn structurally identical primitives into distinct semantic values, catching argument-swapping bugs before they ship. **The builder pattern with generics** enforces multi-step construction contracts at compile time, not runtime. **The `satisfies` operator** validates shape while preserving specificity, giving you the best of annotation and inference.

Each pattern has a learning curve. But each one pays for itself the first time it catches a bug that would otherwise have required a production incident to discover. The real power is in combining them: branded types feeding into discriminated unions, builders validated with `satisfies`, template literals deriving handler names from domain event types.

TypeScript's type system is a tool. These patterns are how you use it well.

---

*About the author: Wilson Xu is a full-stack engineer who writes about TypeScript, system design, and developer tooling.*
