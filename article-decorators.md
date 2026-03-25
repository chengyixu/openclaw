# TC39 Decorators in TypeScript 5: CLI Command Registration Made Elegant

TypeScript 5.0 shipped native support for TC39 Stage 3 decorators, replacing the experimental `--experimentalDecorators` flag that powered Angular, NestJS, and countless enterprise codebases for nearly a decade. The new standard decorators are simpler, more predictable, and require zero runtime libraries. In this article, we will build a `@command` decorator pattern that auto-registers CLI handler methods, eliminating boilerplate and producing a registration system that reads like documentation.

## The Problem: Manual CLI Registration

Most CLI tools built in TypeScript follow the same tedious pattern. You define handler functions, then wire them into a registry or argument parser by hand:

```typescript
const commands = new Map<string, (args: string[]) => void>();

function registerGreet(args: string[]) {
  console.log(`Hello, ${args[0] ?? "world"}!`);
}

function registerBuild(args: string[]) {
  console.log("Building project...");
}

commands.set("greet", registerGreet);
commands.set("build", registerBuild);
```

Every new command requires touching two places: the function definition and the registration call. In a CLI with 30 or 40 subcommands, this becomes a maintenance burden and a source of silent bugs when someone writes a handler but forgets to register it.

## Stage 3 Decorators: The Basics

TC39 Stage 3 decorators are fundamentally different from the legacy TypeScript experimental decorators. They do not rely on `reflect-metadata`. They do not use `Reflect.defineMetadata`. Instead, they receive a well-defined `context` object that provides the decorated element's name, kind, and access utilities, plus an `addInitializer` hook for running code when the class is instantiated.

A method decorator has this signature:

```typescript
type MethodDecorator = (
  target: Function,
  context: ClassMethodDecoratorContext
) => Function | void;
```

The `context` parameter gives you `context.name` (the method name as a string or symbol), `context.kind` (always `"method"` for method decorators), and `context.addInitializer` which queues a callback to run during class construction. This last piece is the key to auto-registration.

## Building the @command Decorator

Here is the complete decorator factory. It accepts an optional command name override and a description, then registers the decorated method into a global command registry:

```typescript
interface CommandEntry {
  name: string;
  description: string;
  handler: (args: string[]) => void;
}

const registry: CommandEntry[] = [];

function command(name?: string, description = "") {
  return function (
    target: Function,
    context: ClassMethodDecoratorContext
  ) {
    const commandName = name ?? String(context.name);

    context.addInitializer(function (this: any) {
      registry.push({
        name: commandName,
        description,
        handler: (args: string[]) => target.call(this, args),
      });
    });
  };
}
```

The decorator does not mutate or replace the method. It simply hooks into the class initialization lifecycle to push an entry into the registry. The `this` binding inside `addInitializer` refers to the newly created instance, so `target.call(this, args)` preserves proper method context.

## Using the Decorator

With the decorator defined, CLI commands become self-documenting class methods:

```typescript
class MyCLI {
  @command("greet", "Greet a user by name")
  greet(args: string[]) {
    const name = args[0] ?? "world";
    console.log(`Hello, ${name}!`);
  }

  @command("build", "Build the project")
  build(args: string[]) {
    console.log("Running build...");
    // build logic here
  }

  @command("deploy", "Deploy to production")
  deploy(args: string[]) {
    const env = args[0] ?? "staging";
    console.log(`Deploying to ${env}...`);
  }
}
```

Instantiating the class triggers all the `addInitializer` callbacks, populating the registry automatically:

```typescript
const cli = new MyCLI();

// registry is now fully populated
const [, , commandName, ...args] = process.argv;
const entry = registry.find((c) => c.name === commandName);

if (!entry) {
  console.log("Available commands:");
  registry.forEach((c) => console.log(`  ${c.name} — ${c.description}`));
  process.exit(1);
}

entry.handler(args);
```

Adding a new command is a one-step operation: write the method, apply the decorator. There is no separate registration file to update.

## Adding Validation with Stacked Decorators

Stage 3 decorators compose naturally. You can layer a `@requireArgs` decorator on top of `@command` to enforce minimum argument counts:

```typescript
function requireArgs(min: number) {
  return function (
    target: Function,
    context: ClassMethodDecoratorContext
  ) {
    return function (this: any, args: string[]) {
      if (args.length < min) {
        console.error(
          `"${String(context.name)}" requires at least ${min} argument(s).`
        );
        process.exit(1);
      }
      return target.call(this, args);
    };
  };
}

class MyCLI {
  @command("deploy", "Deploy to a target environment")
  @requireArgs(1)
  deploy(args: string[]) {
    console.log(`Deploying to ${args[0]}...`);
  }
}
```

Decorators apply bottom-up: `@requireArgs` wraps the method first, then `@command` registers the wrapped version. The validation runs before the handler body, and the ordering is deterministic per the spec.

## Comparison with reflect-metadata

The legacy approach using `--experimentalDecorators` and the `reflect-metadata` polyfill looked like this:

```typescript
import "reflect-metadata";

function command(name: string) {
  return function (target: any, propertyKey: string) {
    const commands = Reflect.getMetadata("commands", target) ?? [];
    commands.push({ name, method: propertyKey });
    Reflect.defineMetadata("commands", commands, target);
  };
}
```

This had several drawbacks. First, `reflect-metadata` is a runtime dependency that adds weight to your bundle. Second, metadata is stored on the prototype, requiring a separate scan step to read it back. Third, the decorator signature (`target, propertyKey, descriptor`) was TypeScript-specific and never advanced through TC39. It was always a dead-end API.

Stage 3 decorators eliminate all three issues. There is no polyfill. Registration happens eagerly via `addInitializer`. The API is a JavaScript standard that will work identically in browsers and runtimes once engines ship native support.

## TypeScript 5 Configuration

To use Stage 3 decorators in TypeScript 5, you need exactly one thing: remove the `experimentalDecorators` flag from your `tsconfig.json`. If that flag is present, TypeScript falls back to the legacy behavior. With it absent, the compiler uses the standard semantics. Your `tsconfig.json` should target ES2022 or later:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "Node16",
    "strict": true
  }
}
```

No additional libraries. No `emitDecoratorMetadata`. No `reflect-metadata` import.

## When to Use This Pattern

The `@command` decorator pattern works well for CLIs with a moderate number of subcommands that share state or configuration through a common class instance. It pairs naturally with dependency injection: the class constructor can accept a config object or service references, and every decorated method has access to them via `this`.

For very large CLIs (think `git` with 150+ subcommands), you may still want file-based routing where each command lives in its own module. But for tools in the 5-to-50 command range, which covers the vast majority of developer CLIs, decorators turn registration from bookkeeping into declaration.

Stage 3 decorators are stable, standardized, and shipping in TypeScript today. If you are still reaching for `reflect-metadata` and experimental flags, now is the time to migrate.
