# Error.cause: Chained Errors for Better CLI Debugging

If you have ever stared at a cryptic `ENOENT: no such file or directory` message from a CLI tool and wondered *which* configuration step actually failed, you already understand the problem that `Error.cause` solves. Introduced in ES2022, this small addition to the `Error` constructor gives JavaScript developers a standardized way to wrap low-level errors with high-level context — producing error chains that make debugging dramatically faster.

## The Problem: Context-Free Errors

Consider a CLI tool that reads a user configuration file, parses it, and connects to a database. When the config file is missing, Node.js throws an error like this:

```
Error: ENOENT: no such file or directory, open '/home/user/.toolrc'
```

That tells you *what* happened at the system call level, but not *why* your tool tried to open that path or *which stage* of initialization failed. In a small script this is tolerable. In a CLI with dozens of modules, each loading files for different reasons, it becomes a guessing game.

Before ES2022, developers typically solved this with string concatenation — catching the original error and throwing a new one whose message included the old message. The original stack trace was lost in the process. Libraries like `VError` from Joyent offered a more structured approach, but they required an external dependency and a non-standard API.

## The ES2022 Solution: The `cause` Option

The `Error()` constructor now accepts an options object with a `cause` property:

```javascript
try {
  const raw = fs.readFileSync(configPath, 'utf8');
  return JSON.parse(raw);
} catch (err) {
  throw new Error(`Failed to load configuration from ${configPath}`, {
    cause: err,
  });
}
```

The new error carries your descriptive message while preserving the original error — its message, its stack trace, and any properties it carried — as a structured property. No information is lost, no string mangling is required, and no third-party library is needed.

The `cause` property is not limited to `Error` instances. You can pass any value — a string, a number, an object — though sticking with `Error` objects gives you the richest debugging information.

## Building an Error Chain

Real CLI tools have multiple layers. A database connection failure might pass through a connection pool, a configuration loader, and finally the top-level command handler. Each layer can wrap the error with its own context:

```javascript
// Layer 1: Network
throw new Error('Connection to postgres:5432 refused', { cause: originalErr });

// Layer 2: Config/Init
throw new Error('Database initialization failed', { cause: networkErr });

// Layer 3: CLI Command
throw new Error('Command "migrate" could not start', { cause: initErr });
```

The result is a chain of errors, each adding one sentence of context. When the CLI catches the final error, it has the full story from user command down to system call.

## Traversing the Chain

Displaying the chain requires a small utility function that walks the `cause` property:

```javascript
function formatErrorChain(err, depth = 0) {
  const indent = '  '.repeat(depth);
  let output = `${indent}${depth === 0 ? 'Error' : 'Caused by'}: ${err.message}\n`;

  if (err.stack) {
    const stackLines = err.stack.split('\n').slice(1, 3);
    output += stackLines.map(line => `${indent}  ${line.trim()}`).join('\n') + '\n';
  }

  if (err.cause instanceof Error) {
    output += formatErrorChain(err.cause, depth + 1);
  }

  return output;
}
```

When a CLI user passes a `--verbose` flag, you print the full chain. In normal mode, you show only the top-level message — giving users a clean experience while preserving the diagnostic depth for when they need it.

```
Error: Command "migrate" could not start
  Caused by: Database initialization failed
    Caused by: Connection to postgres:5432 refused
      Caused by: connect ECONNREFUSED 127.0.0.1:5432
```

That is four lines that tell the complete story. No log diving required.

## Comparison with VError

Joyent's `VError` library has served the Node.js community well for over a decade. It offers `cause()` access, `WError` for wrapping without message concatenation, and `info()` for attaching metadata. However, it comes with trade-offs:

- **Dependency cost.** `VError` pulls in `assert-plus`, `core-util-is`, and `extsprintf`. For a lightweight CLI, that is unwanted weight.
- **Non-standard API.** `VError` uses `sprintf`-style formatting and a `.cause()` method rather than a property. New contributors have to learn its conventions.
- **No ecosystem integration.** Because `Error.cause` is part of the language specification, tooling like Chrome DevTools, Node.js inspect, and testing frameworks are adding native support for displaying cause chains. `VError` will never get that treatment.

If you are starting a new project, `Error.cause` is the clear choice. If you maintain an existing codebase using `VError`, migration is straightforward: replace `new VError(previousErr, 'message')` with `new Error('message', { cause: previousErr })` and swap `.cause()` method calls with `.cause` property access.

## Practical Tips for CLI Authors

1. **Wrap at boundaries.** Add a cause-wrapped error at every architectural boundary — file I/O, network calls, config parsing, plugin loading. Do not wrap inside tight loops or hot paths.
2. **Keep messages short and unique.** Each layer should add exactly one fact: which operation failed and on what input. The chain assembles the full narrative.
3. **Use `instanceof` checks.** Because `cause` preserves the original error type, you can inspect the root cause to decide on exit codes: `ENOENT` might mean exit code 2, `ECONNREFUSED` might mean exit code 3.
4. **Test your chains.** Write assertions that verify `err.cause.cause.message` matches the expected root error. This ensures refactoring does not silently swallow context.

## Conclusion

`Error.cause` is one of those features that seems trivially small until you use it in production. A single options property eliminates an entire class of debugging frustration — lost stack traces, cryptic messages, and the dependency overhead of error-wrapping libraries. For CLI authors, where clear error output is the difference between a tool people love and a tool people abandon, chained errors are now a zero-cost best practice baked right into the language.
