# EventEmitter Patterns in CLI Tools

Building a CLI tool that does one thing well is straightforward. Building one that other developers can extend, monitor, and hook into requires a fundamentally different architecture. The EventEmitter pattern, native to Node.js since its earliest days, remains the most effective way to add plugin systems, progress reporting, and lifecycle hooks to command-line tools without turning your codebase into a tangled mess of callbacks.

## Why EventEmitter Fits CLI Tools

CLI tools follow a natural lifecycle: initialization, argument parsing, execution, and teardown. Each phase represents a moment where external code might want to intervene. A linter might let plugins register custom rules before execution. A build tool might report progress during compilation. A deployment script might trigger notifications after completion.

EventEmitter gives you decoupled communication. The core tool emits signals without knowing or caring who listens. Plugins subscribe to the events they need. Neither side depends on the other's implementation.

```javascript
import { EventEmitter } from "node:events";

class CLI extends EventEmitter {
  async run(args) {
    this.emit("init", { args });
    const config = await this.loadConfig();
    this.emit("config:loaded", config);
    const result = await this.execute(config);
    this.emit("complete", result);
    return result;
  }
}
```

Any plugin can hook into `init`, `config:loaded`, or `complete` without modifying the core logic.

## Building a Plugin System

The most practical application of EventEmitter in CLI tools is a plugin architecture. Each plugin is a function that receives the CLI instance and registers event listeners.

```javascript
function timestampPlugin(cli) {
  cli.on("command:start", ({ name }) => {
    console.log(`[${new Date().toISOString()}] Starting: ${name}`);
  });

  cli.on("command:end", ({ name, duration }) => {
    console.log(`[${new Date().toISOString()}] Finished: ${name} in ${duration}ms`);
  });
}

function metricsPlugin(cli) {
  const stats = { commands: 0, errors: 0 };

  cli.on("command:end", () => stats.commands++);
  cli.on("error", () => stats.errors++);
  cli.on("shutdown", () => {
    fs.writeFileSync(".cli-metrics.json", JSON.stringify(stats));
  });
}

// Registration
const app = new CLI();
[timestampPlugin, metricsPlugin].forEach((p) => p(app));
```

This pattern scales cleanly. Each plugin is isolated, testable in isolation, and can be enabled or disabled through configuration without touching core code.

## Progress Reporting

Long-running CLI operations benefit enormously from progress events. Rather than coupling your business logic to a specific progress bar library, emit progress events and let the presentation layer handle display.

```javascript
class FileProcessor extends EventEmitter {
  async processDirectory(dir) {
    const files = await fs.promises.readdir(dir);
    this.emit("progress:start", { total: files.length });

    for (let i = 0; i < files.length; i++) {
      await this.processFile(files[i]);
      this.emit("progress:tick", { current: i + 1, total: files.length, file: files[i] });
    }

    this.emit("progress:end");
  }
}

// Consumer decides how to render
const processor = new FileProcessor();
processor.on("progress:tick", ({ current, total, file }) => {
  const pct = Math.round((current / total) * 100);
  process.stdout.write(`\r[${pct}%] Processing ${file}...`);
});
```

This separation means you can swap rendering libraries, suppress output in CI environments, or pipe progress data to a log file, all without changing the processing logic.

## Lifecycle Hooks

Lifecycle hooks let consumers intercept and modify behavior at defined points. The key distinction from simple events is that hooks often support asynchronous execution and can influence the outcome.

```javascript
class DeployCLI extends EventEmitter {
  async deploy(target) {
    // Pre-deploy hook: listeners can throw to abort
    await this.emitAsync("pre-deploy", { target });

    const result = await this.performDeploy(target);

    // Post-deploy hook
    await this.emitAsync("post-deploy", { target, result });
    return result;
  }

  async emitAsync(event, data) {
    const listeners = this.listeners(event);
    for (const listener of listeners) {
      await listener(data);
    }
  }
}
```

Note that the built-in `emit` is synchronous. The `emitAsync` helper above runs listeners sequentially, awaiting each one. This is critical for lifecycle hooks where ordering and async operations matter.

## Typed Events with TypeScript

Vanilla EventEmitter has no type safety. You can emit any string and pass any data. TypeScript fixes this with a typed wrapper pattern.

```typescript
import { EventEmitter } from "node:events";

interface CLIEvents {
  "command:start": [{ name: string; args: string[] }];
  "command:end": [{ name: string; duration: number }];
  error: [Error];
  shutdown: [];
}

class TypedCLI extends (EventEmitter as {
  new (): TypedEmitter<CLIEvents>;
}) {}

type TypedEmitter<T extends Record<string, unknown[]>> = {
  on<K extends keyof T>(event: K, listener: (...args: T[K]) => void): void;
  emit<K extends keyof T>(event: K, ...args: T[K]): boolean;
  off<K extends keyof T>(event: K, listener: (...args: T[K]) => void): void;
};
```

Now `cli.emit("command:start", { name: 42 })` produces a compile-time error. Every listener gets full autocomplete on the event payload. This eliminates an entire class of runtime bugs where event names are misspelled or payloads have the wrong shape.

## Avoiding Memory Leaks

EventEmitter defaults to warning at 11 listeners per event. In CLI tools with dynamic plugin loading, this limit gets hit fast, and developers often silence it with `setMaxListeners(0)`. That hides real leaks.

The actual fix is disciplined cleanup. Remove listeners when plugins unload. Use `once` for one-shot events. In long-running CLI daemons, track listener counts.

```javascript
function plugin(cli) {
  const handler = (data) => processData(data);
  cli.on("data", handler);

  // Return cleanup function
  return () => cli.off("data", handler);
}

// Plugin manager tracks cleanup
const cleanups = plugins.map((p) => p(cli));
// On shutdown:
cleanups.forEach((fn) => fn());
```

Using `AbortSignal` with the `events.on` helper in Node 16+ also helps manage listener lifetimes in async iteration patterns.

## EventTarget as an Alternative

The web-standard `EventTarget` is available in Node.js and offers a few advantages: it works identically in browser and server environments, integrates with `AbortController` natively, and uses `Event` objects that are harder to misuse than arbitrary arguments.

```javascript
class CLI extends EventTarget {
  run() {
    this.dispatchEvent(new CustomEvent("init", { detail: { version: "1.0" } }));
  }
}

const cli = new CLI();
const controller = new AbortController();
cli.addEventListener("init", (e) => console.log(e.detail), { signal: controller.signal });
// Automatic cleanup:
controller.abort();
```

The tradeoff is verbosity. `dispatchEvent(new CustomEvent(...))` is heavier than `emit(...)`. For internal CLI tools where cross-platform compatibility is irrelevant, EventEmitter remains the more ergonomic choice. For libraries meant to run in both Node and the browser, EventTarget avoids shipping a polyfill.

## Practical Recommendations

Start with EventEmitter for internal CLI tools. Define a clear event catalog in your documentation. Use TypeScript interfaces to enforce event contracts. Implement `emitAsync` if you need lifecycle hooks that support async listeners. Always provide cleanup mechanisms for plugins. Reserve EventTarget for code that must be runtime-agnostic.

The EventEmitter pattern will not make a bad CLI architecture good. But applied to a well-structured tool, it provides the extensibility seams that turn a single-purpose script into a platform other developers want to build on.
