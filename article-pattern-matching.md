# Pattern Matching in JavaScript: The TC39 match() Proposal

Pattern matching is one of the most requested features in JavaScript. Languages like Rust, Scala, and Elixir have had it for years, and now JavaScript is finally catching up. The TC39 `match` expression proposal (currently at Stage 1) introduces a powerful, declarative way to branch logic based on the shape and value of data. If you have ever written a sprawling chain of `if/else` statements or felt limited by `switch`, this proposal is for you.

## What Is Pattern Matching?

Pattern matching lets you test a value against a series of patterns and execute code based on the first pattern that matches. Unlike `switch`, which only compares against discrete values, pattern matching can destructure objects, check types, apply guards, and nest patterns arbitrarily deep.

Think of it as `switch` on steroids: instead of matching a single value, you match against the *structure* of data.

## The match() Expression Syntax

The proposed syntax uses a `match` keyword followed by the value to inspect, then a block of `when` clauses:

```javascript
const result = match (response) {
  when ({ status: 200, body }) -> body,
  when ({ status: 404 }) -> "Not Found",
  when ({ status: 500 }) -> "Server Error",
  when ({ status }) if (status >= 300 && status < 400) -> "Redirect",
  when (_) -> "Unknown",
};
```

Several things stand out immediately. First, `match` is an *expression* — it returns a value, so you can assign it directly to a variable. Second, each `when` clause uses destructuring patterns that look familiar to anyone who has used ES6 destructuring. Third, the wildcard `_` acts as a catch-all default case.

The arrow `->` separates the pattern from the result expression. No `break` statements, no fallthrough bugs, no curly braces around each case.

## Guards: Adding Conditions to Patterns

Sometimes a structural match is not enough. Guards let you attach an arbitrary boolean condition to a `when` clause using the `if` keyword:

```javascript
const label = match (score) {
  when (n) if (n >= 90) -> "A",
  when (n) if (n >= 80) -> "B",
  when (n) if (n >= 70) -> "C",
  when (n) if (n >= 60) -> "D",
  when (_) -> "F",
};
```

Guards are evaluated after the pattern matches, giving you two layers of filtering. The variable `n` is bound by the pattern and available inside the guard. This eliminates the need for intermediate variables or nested ternaries.

## Nested Patterns

Where pattern matching truly shines is in nested data. Consider an API response with multiple levels of structure:

```javascript
const message = match (event) {
  when ({ type: "click", target: { id: "submit" } }) -> "Form submitted",
  when ({ type: "click", target: { id: "cancel" } }) -> "Cancelled",
  when ({ type: "keydown", key: "Enter" }) -> "Enter pressed",
  when ({ type: "keydown", key: "Escape" }) -> "Escaped",
  when (_) -> "Unhandled event",
};
```

Each `when` clause destructures multiple levels deep in a single line. With `switch` or `if/else`, this would require nested conditionals and temporary variables. Pattern matching flattens the logic into a readable, linear structure.

You can also match arrays and combine array and object patterns:

```javascript
const description = match (point) {
  when ([0, 0]) -> "origin",
  when ([x, 0]) -> `on the x-axis at ${x}`,
  when ([0, y]) -> `on the y-axis at ${y}`,
  when ([x, y]) -> `at (${x}, ${y})`,
};
```

## How match() Compares to switch

The `switch` statement has well-known pain points. Fallthrough is the default behavior, meaning a missing `break` silently introduces bugs. Cases can only match against primitive values — you cannot destructure or check shapes. And `switch` is a statement, not an expression, so you cannot use it inline.

| Feature | switch | match |
|---|---|---|
| Expression | No | Yes |
| Destructuring | No | Yes |
| Nested patterns | No | Yes |
| Guards | No | Yes |
| Fallthrough | Yes (bug-prone) | No |
| Exhaustiveness | No | Planned |

The proposal also envisions *exhaustiveness checking*, where the engine (or a linter) can warn you if your patterns do not cover all possible cases. This is a major safety improvement, especially when working with tagged unions or enum-like values.

## TypeScript Discriminated Unions: The Current Alternative

TypeScript developers already have a partial workaround through discriminated unions. A discriminated union is a union type where each member has a common literal property (the "discriminant") that TypeScript can narrow on:

```typescript
type Shape =
  | { kind: "circle"; radius: number }
  | { kind: "rectangle"; width: number; height: number }
  | { kind: "triangle"; base: number; height: number };

function area(shape: Shape): number {
  switch (shape.kind) {
    case "circle":
      return Math.PI * shape.radius ** 2;
    case "rectangle":
      return shape.width * shape.height;
    case "triangle":
      return 0.5 * shape.base * shape.height;
  }
}
```

TypeScript narrows the type inside each `case` branch, giving you access to the correct properties. This is powerful, but it only works when you have a single discriminant field, and the syntax is still a plain `switch` statement with all its ergonomic limitations.

With `match`, the same code becomes:

```javascript
const a = match (shape) {
  when ({ kind: "circle", radius: r }) -> Math.PI * r ** 2,
  when ({ kind: "rectangle", width: w, height: h }) -> w * h,
  when ({ kind: "triangle", base: b, height: h }) -> 0.5 * b * h,
};
```

No type annotations needed for the pattern itself — the structure *is* the type check. When TypeScript eventually supports `match` expressions, you will get the best of both worlds: structural pattern matching with full type inference and exhaustiveness checking built into the compiler.

## What You Can Do Today

The `match` proposal is at Stage 1, meaning the syntax may still change. But you can experiment with the concept today. Libraries like `ts-pattern` by Gabriel Vergnaud bring pattern matching to TypeScript right now, with exhaustiveness checking, nested patterns, and guards. The API looks remarkably similar to the proposal:

```typescript
import { match, P } from "ts-pattern";

const result = match(response)
  .with({ status: 200, body: P.select() }, (body) => body)
  .with({ status: P.number.gte(400) }, () => "Error")
  .exhaustive();
```

## Looking Ahead

Pattern matching will fundamentally change how JavaScript developers write branching logic. It replaces verbose, error-prone `switch` statements and deeply nested `if/else` chains with concise, declarative expressions. Combined with TypeScript's type system, it will make JavaScript one of the most expressive mainstream languages for working with structured data.

The proposal still has ground to cover at TC39, but the direction is clear. Start exploring `ts-pattern` today, and you will be ready when `match` lands natively in the language.
