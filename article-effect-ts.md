# Effect-TS: Typed Error Handling for CLI Tools

If you have ever built a CLI tool in TypeScript, you know the pain: a try/catch block wrapping a try/catch block wrapping another try/catch block, each one catching `unknown` and forcing you to narrow the error type by hand. The error channel is invisible to the compiler, untraceable in code review, and almost impossible to refactor safely. Effect-TS eliminates that entire category of problem by making errors a first-class, fully typed part of every computation.

## What Is Effect-TS?

Effect-TS is a TypeScript library that gives you a single data type — `Effect<A, E, R>` — to model any operation that can succeed with a value `A`, fail with a typed error `E`, or require some set of dependencies `R`. Think of it as a supercharged `Promise` that tracks errors and dependencies at the type level instead of hiding them behind `unknown`.

The library ships as `effect` on npm. It is not a framework. You can adopt it incrementally in one module of an existing codebase or use it to architect an entire application. Under the hood, it provides a fiber-based runtime, structured concurrency, resource management, retries, scheduling, metrics, tracing, and more — but for CLI tools the killer feature is the typed error channel.

```bash
npm install effect
```

## Typed Errors vs try/catch

In standard TypeScript, every `throw` produces an `unknown` at the catch site:

```typescript
async function readConfig(path: string): Promise<Config> {
  const raw = await fs.readFile(path, "utf-8"); // throws if missing
  return JSON.parse(raw);                        // throws if malformed
}
```

The caller has no idea whether `readConfig` can fail, what kinds of failures are possible, or whether all failures have been handled. The compiler gives you zero help.

With Effect, you declare errors as data:

```typescript
import { Effect, Data } from "effect";

class FileNotFound extends Data.TaggedError("FileNotFound")<{
  readonly path: string;
}> {}

class InvalidJson extends Data.TaggedError("InvalidJson")<{
  readonly message: string;
}> {}

const readConfig = (path: string): Effect.Effect<Config, FileNotFound | InvalidJson> =>
  Effect.gen(function* () {
    const raw = yield* Effect.tryPromise({
      try: () => fs.readFile(path, "utf-8"),
      catch: () => new FileNotFound({ path }),
    });
    return yield* Effect.try({
      try: () => JSON.parse(raw) as Config,
      catch: (e) => new InvalidJson({ message: String(e) }),
    });
  });
```

Now the return type literally says `FileNotFound | InvalidJson`. Any caller that does not handle both error branches gets a compile error. You can pattern-match on them, recover from one while propagating the other, or let them bubble up — and the compiler tracks every decision.

```typescript
const program = readConfig("config.json").pipe(
  Effect.catchTag("FileNotFound", (err) =>
    Effect.succeed(defaultConfig) // recover with a default
  )
);
// program: Effect<Config, InvalidJson>
// FileNotFound is gone — the compiler knows it was handled.
```

This is not checked exceptions from Java. There is no boilerplate ceremony. Error types compose automatically through `pipe` and `gen`, and you never write a type annotation unless you want to.

## The Layer System for Dependency Injection

CLI tools need services: a file system abstraction, a logger, an HTTP client, a database connection. Effect models these as the `R` (requirements) parameter. You define a service with `Context.Tag`, implement it in a `Layer`, and provide layers at the edge of your program.

```typescript
import { Context, Layer, Effect } from "effect";

class Logger extends Context.Tag("Logger")<
  Logger,
  { readonly log: (msg: string) => Effect.Effect<void> }
>() {}

const ConsoleLogger = Layer.succeed(Logger, {
  log: (msg) => Effect.sync(() => console.log(msg)),
});

const program = Effect.gen(function* () {
  const logger = yield* Logger;
  yield* logger.log("CLI started");
});

// Provide the dependency and run
Effect.runPromise(program.pipe(Effect.provide(ConsoleLogger)));
```

The `R` parameter ensures the compiler rejects any attempt to run `program` without providing `Logger`. Layers compose horizontally (merge independent services) and vertically (one layer depends on another). For testing, swap `ConsoleLogger` for a `TestLogger` that captures output in an array — no mocking libraries needed.

## pipe and flow Composition

Effect uses `pipe` for left-to-right transformation of a single value and `flow` for point-free function composition. Both replace deeply nested function calls with readable pipelines.

```typescript
import { pipe, flow } from "effect";

// pipe: transform a value step by step
const result = pipe(
  readConfig("config.json"),
  Effect.map((cfg) => cfg.outputDir),
  Effect.flatMap(ensureDirectory),
  Effect.tap((dir) => logMessage(`Output directory: ${dir}`)),
  Effect.catchAll((err) => Effect.fail(new CLIError({ cause: err }))),
);

// flow: compose functions for reuse
const parseAndValidate = flow(
  parseArgs,
  Effect.flatMap(validateFlags),
  Effect.flatMap(resolveDefaults),
);
```

Every step in the pipeline is type-checked. If `ensureDirectory` introduces a new error type, it appears in the pipeline's error channel automatically.

## How Does Effect Compare to fp-ts?

fp-ts pioneered typed functional programming in TypeScript. Effect owes it a philosophical debt. But the two libraries occupy different design points.

fp-ts gives you individual algebraic data types — `Option`, `Either`, `TaskEither`, `ReaderTaskEither` — and you pick the right monad transformer stack for each situation. This is powerful but creates friction: you end up with deeply nested generic types, manual lifting between layers, and no built-in runtime.

Effect collapses the entire stack into one type. `Effect<A, E, R>` already encodes optionality (use `Option` inside), async (always), errors (the `E` channel), and dependencies (the `R` channel). There is no monad transformer juggling. The library also provides a production-grade runtime with fiber-based concurrency, interruption, finalization, and resource safety — features you would have to bolt on manually with fp-ts.

If you are starting a new project today, Effect is the pragmatic choice. If you have an existing fp-ts codebase that works well, there is no urgent reason to migrate.

## Practical CLI Example

Here is a small but complete CLI tool that reads a configuration file, processes input files, and writes output — with every error typed and every dependency injected.

```typescript
import { Effect, Layer, Console } from "effect";
import { NodeContext, NodeRuntime } from "@effect/platform-node";
import { FileSystem } from "@effect/platform";

class ConfigError extends Data.TaggedError("ConfigError")<{
  readonly reason: string;
}> {}

class ProcessError extends Data.TaggedError("ProcessError")<{
  readonly file: string;
  readonly reason: string;
}> {}

const loadConfig = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const raw = yield* fs.readFileString("tool.json").pipe(
    Effect.mapError(() => new ConfigError({ reason: "tool.json not found" }))
  );
  return yield* Effect.try({
    try: () => JSON.parse(raw) as { files: string[]; outDir: string },
    catch: () => new ConfigError({ reason: "Invalid JSON in tool.json" }),
  });
});

const processFile = (file: string) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const content = yield* fs.readFileString(file).pipe(
      Effect.mapError(() => new ProcessError({ file, reason: "not found" }))
    );
    yield* Console.log(`Processed ${file}: ${content.length} bytes`);
    return content.toUpperCase();
  });

const program = Effect.gen(function* () {
  const config = yield* loadConfig;
  const results = yield* Effect.forEach(config.files, processFile, {
    concurrency: 4,
  });
  const fs = yield* FileSystem.FileSystem;
  yield* fs.writeFileString(
    `${config.outDir}/output.txt`,
    results.join("\n")
  );
  yield* Console.log("Done.");
});

program.pipe(
  Effect.provide(NodeContext.layer),
  Effect.catchTags({
    ConfigError: (e) => Console.error(`Config error: ${e.reason}`),
    ProcessError: (e) => Console.error(`Failed on ${e.file}: ${e.reason}`),
  }),
  NodeRuntime.runMain
);
```

Run it and every failure path is visible, typed, and handled. Add a new error class tomorrow and the compiler will tell you everywhere it needs attention.

## When to Reach for Effect

Effect shines when your CLI tool has multiple failure modes, needs dependency injection for testability, or coordinates concurrent work like parallel file processing or network requests. For a five-line script that calls one API, it is overkill. For anything you plan to maintain, test, or extend, the typed error channel alone pays for the learning curve within a week.

Start by replacing one `try/catch` with `Effect.tryPromise`. Watch the error type propagate through your pipeline. Once the compiler catches a bug you would have missed, you will not go back.
