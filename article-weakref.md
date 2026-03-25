# WeakRef and FinalizationRegistry in CLI Tools

Modern CLI tools are no longer simple fire-and-forget scripts. Long-running daemons, file watchers, dev servers, and interactive prompts can run for hours or even days. In these environments, memory leaks silently degrade performance until your tool crashes or your system grinds to a halt. JavaScript's `WeakRef` and `FinalizationRegistry`, introduced in ES2021, provide powerful primitives for building memory-sensitive caches and deterministic cleanup in Node.js CLI applications. This article explores practical patterns that keep your CLI tools lean and reliable.

## The Problem: Caches That Never Let Go

Consider a CLI tool that processes configuration files, parses ASTs, or fetches remote schemas. A naive caching strategy uses a plain `Map`:

```javascript
const cache = new Map();

function getConfig(filePath) {
  if (cache.has(filePath)) return cache.get(filePath);
  const config = parseConfig(readFileSync(filePath, 'utf8'));
  cache.set(filePath, config);
  return config;
}
```

This cache grows monotonically. In a file watcher that processes thousands of files over a session, every parsed config object stays in memory forever. The `Map` holds strong references, preventing garbage collection even when no other part of your program needs those objects.

## WeakRef: References That Bow to the Garbage Collector

A `WeakRef` wraps an object without preventing its collection. When the garbage collector reclaims the target, `deref()` returns `undefined`:

```javascript
const configCache = new Map();

function getCachedConfig(filePath) {
  const ref = configCache.get(filePath);
  if (ref) {
    const config = ref.deref();
    if (config !== undefined) return config;
  }

  const config = parseConfig(readFileSync(filePath, 'utf8'));
  configCache.set(filePath, new WeakRef(config));
  return config;
}
```

Now the cache cooperates with the garbage collector. When memory pressure rises, unused config objects get collected. The `Map` still holds the keys and `WeakRef` wrappers, but those are trivially small compared to the parsed config trees they pointed to.

### Important Caveat: Stale Keys

The `Map` keys and dead `WeakRef` objects accumulate. In a long-running CLI, this can itself become a leak, albeit a much smaller one. This is where `FinalizationRegistry` enters the picture.

## FinalizationRegistry: Cleanup Callbacks After Collection

`FinalizationRegistry` lets you register a callback that fires after an object is garbage-collected. This is the missing piece for fully self-cleaning caches:

```javascript
const cache = new Map();

const registry = new FinalizationRegistry((filePath) => {
  const ref = cache.get(filePath);
  if (ref && ref.deref() === undefined) {
    cache.delete(filePath);
  }
});

function getCachedConfig(filePath) {
  const ref = cache.get(filePath);
  if (ref) {
    const config = ref.deref();
    if (config !== undefined) return config;
  }

  const config = parseConfig(readFileSync(filePath, 'utf8'));
  cache.set(filePath, new WeakRef(config));
  registry.register(config, filePath);
  return config;
}
```

When the garbage collector reclaims a config object, the registry callback removes the stale key from the `Map`. The cache stays compact without any manual expiration logic.

## Pattern: Resource Pool with Automatic Cleanup

CLI tools that manage child processes, database connections, or temporary files benefit enormously from automatic cleanup. Here is a pattern for a temporary file pool:

```javascript
import { mkdtempSync, writeFileSync, unlinkSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

const tempRegistry = new FinalizationRegistry((tempPath) => {
  try {
    unlinkSync(tempPath);
  } catch {
    // File already removed or inaccessible
  }
});

function createManagedTempFile(content) {
  const dir = mkdtempSync(join(tmpdir(), 'cli-'));
  const tempPath = join(dir, 'data.tmp');
  writeFileSync(tempPath, content);

  const handle = { path: tempPath, read: () => readFileSync(tempPath, 'utf8') };
  tempRegistry.register(handle, tempPath);
  return handle;
}
```

When `handle` goes out of scope and gets collected, the temporary file is cleaned up automatically. No `try/finally` blocks scattered across your codebase, no forgotten cleanup in error paths.

## Pattern: Connection Cache for Multi-Server CLIs

CLI tools that interact with multiple API endpoints or databases can use WeakRef-based connection caching:

```javascript
const connections = new Map();
const connRegistry = new FinalizationRegistry((endpoint) => {
  connections.delete(endpoint);
  console.error(`[gc] Connection to ${endpoint} released`);
});

function getConnection(endpoint) {
  const ref = connections.get(endpoint);
  if (ref) {
    const conn = ref.deref();
    if (conn) return conn;
  }

  const conn = createConnection(endpoint);
  connections.set(endpoint, new WeakRef(conn));
  connRegistry.register(conn, endpoint);
  return conn;
}
```

Connections to endpoints that are no longer actively used get cleaned up by the garbage collector, while frequently accessed endpoints stay cached.

## Guardrails and Gotchas

**Do not rely on finalization for correctness.** The spec makes no guarantees about timing. A finalizer might run milliseconds after collection, or much later. For critical resource cleanup (closing file descriptors, releasing locks), always provide an explicit `dispose()` method. Use `FinalizationRegistry` as a safety net, not the primary mechanism.

**Avoid resurrecting objects in finalizers.** If your cleanup callback stores a strong reference to another object, you can create subtle retention chains. Keep finalizer callbacks simple: delete a key, close a handle, log a message.

**Test under memory pressure.** Use `--max-old-space-size` to constrain the V8 heap during testing. This forces more frequent garbage collection and exposes issues with WeakRef-based caches faster.

**Use `WeakMap` when keys are objects.** If your cache key is an object (not a string or number), `WeakMap` is simpler and more appropriate than the `WeakRef` + `Map` pattern. The `WeakRef` pattern shines when keys are primitives but values are expensive objects.

## When to Reach for These Tools

Not every CLI tool needs `WeakRef`. Short-lived commands that run and exit in seconds can cache aggressively without concern. But these primitives become essential when your tool:

- Runs as a daemon or watcher for extended periods
- Processes a large or unbounded number of files or inputs
- Manages external resources like connections, child processes, or temporary files
- Needs to stay within tight memory budgets in containerized environments

## Conclusion

`WeakRef` and `FinalizationRegistry` bridge the gap between JavaScript's automatic memory management and the deterministic resource handling that robust CLI tools demand. By building memory-sensitive caches that shrink under pressure and registering cleanup callbacks for external resources, you can write CLI tools that run indefinitely without leaking memory or orphaning resources. The patterns are simple, the guardrails are clear, and the payoff is a CLI tool that respects both the developer's intent and the system's constraints.
