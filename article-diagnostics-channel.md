# diagnostics_channel: Node.js Built-in Observability for CLI Tools

Modern CLI tools demand visibility into what happens at runtime — from HTTP requests to database queries to custom business logic. Node.js ships with `diagnostics_channel`, a built-in module that provides a lightweight publish/subscribe mechanism purpose-built for instrumentation and observability. Unlike bolted-on logging libraries, it lives inside the runtime itself, meaning zero dependencies and near-zero overhead when no subscribers are active.

This guide walks through the Channel API, publishing and subscribing to events, tracing HTTP requests, building custom instrumentation, how it compares to EventEmitter, and practical production monitoring patterns.

## The Channel API

The `diagnostics_channel` module revolves around named channels. A channel is a simple conduit: producers publish messages to it, and consumers subscribe to receive them. You create or retrieve a channel by name using `channel()`:

```js
const dc = require('node:diagnostics_channel');

const myChannel = dc.channel('my-cli-tool:request');
```

Channel names are strings, and the convention is to use colon-delimited namespaces (`module:event`). Calling `channel()` with the same name always returns the same channel instance, so publishers and subscribers do not need to share a reference — they just agree on the name.

Key methods on a channel:

- **`channel.publish(message)`** — sends a message object to all active subscribers.
- **`channel.subscribe(callback)`** — registers a function to receive messages.
- **`channel.unsubscribe(callback)`** — removes a previously registered subscriber.
- **`channel.hasSubscribers`** — a boolean property that returns `true` if at least one subscriber is active. This is critical for performance: producers can skip expensive serialization when nobody is listening.

There is also `dc.tracingChannel(name)`, introduced in newer Node.js versions, which creates a set of related channels for start/end/error tracing — more on that below.

## Publishing and Subscribing

The publish/subscribe pattern is straightforward. A publisher emits structured data, and any number of subscribers react to it:

```js
const dc = require('node:diagnostics_channel');
const ch = dc.channel('cli:command-run');

// Subscriber — could be in a completely separate module
ch.subscribe(({ command, duration }) => {
  console.log(`Command "${command}" executed in ${duration}ms`);
});

// Publisher — in your CLI's core logic
function runCommand(name, fn) {
  const start = performance.now();
  const result = fn();
  const duration = performance.now() - start;

  if (ch.hasSubscribers) {
    ch.publish({ command: name, duration });
  }
  return result;
}
```

The `hasSubscribers` guard ensures that when no monitoring code is loaded, the publish call is effectively free. This makes diagnostics_channel safe to embed in hot paths without measurable performance impact.

## Tracing HTTP Requests

Node.js core modules already publish to built-in diagnostic channels. The `undici` HTTP client (which powers `fetch` in Node.js 18+) emits events on channels like `undici:request:create`, `undici:request:headers`, and `undici:request:trailers`. You can tap into these without modifying any HTTP code:

```js
const dc = require('node:diagnostics_channel');

dc.subscribe('undici:request:create', ({ request }) => {
  console.log(`[HTTP] ${request.method} ${request.origin}${request.path}`);
});

dc.subscribe('undici:request:headers', ({ request, response }) => {
  console.log(`[HTTP] ${response.statusCode} for ${request.path}`);
});
```

For the legacy `http` module, channels like `http.client.request.start` and `http.server.request.start` serve a similar purpose. This means your CLI tool gets HTTP tracing for free — no monkey-patching, no wrapper functions, no third-party libraries.

## Custom Instrumentation

For CLI tools, custom instrumentation typically covers command execution, plugin loading, file I/O, and error boundaries. The `tracingChannel` API streamlines this by creating a family of channels (`start`, `end`, `asyncStart`, `asyncEnd`, `error`) under one namespace:

```js
const dc = require('node:diagnostics_channel');
const tracer = dc.tracingChannel('cli:plugin-load');

function loadPlugin(name) {
  return tracer.traceSync(() => {
    const mod = require(`./plugins/${name}`);
    mod.init();
    return mod;
  }, { name });
}
```

Subscribers can then listen to `cli:plugin-load.start` and `cli:plugin-load.end` independently, capturing timing, errors, and context without the instrumented code knowing or caring about observers.

For async operations, `tracePromise` and `traceCallback` handle the asynchronous lifecycle automatically, firing `asyncStart` and `asyncEnd` at the correct moments even across event loop ticks.

## Comparison with EventEmitter

On the surface, `diagnostics_channel` looks like EventEmitter. Both are pub/sub. But there are important differences:

| Aspect | EventEmitter | diagnostics_channel |
|---|---|---|
| **Coupling** | Requires a shared emitter instance | Decoupled via named channels (string-based lookup) |
| **Overhead** | Always dispatches when listeners exist | `hasSubscribers` enables zero-cost when idle |
| **Purpose** | Application-level events | Cross-cutting instrumentation and diagnostics |
| **Scope** | Instance-scoped | Process-global (singleton channels by name) |
| **Error handling** | Uncaught errors crash the emitter | Subscriber errors are isolated |

EventEmitter is the right choice for domain events within your application (e.g., "file uploaded," "user created"). `diagnostics_channel` is the right choice for observability concerns that cut across module boundaries — logging, tracing, metrics collection — where the producer should not know or depend on the consumer.

## Production Monitoring Patterns

In production CLI tools, diagnostics_channel enables several powerful patterns:

**Structured logging without coupling.** Your core logic publishes raw events. A separate logging module subscribes and formats them for stdout, a file, or a remote service. Swap logging backends without touching business logic.

**Performance budgets.** Subscribe to command channels and flag any operation exceeding a threshold. In CI environments, this can fail the build if a command regresses:

```js
dc.subscribe('cli:command-run', ({ command, duration }) => {
  if (duration > BUDGET_MS) {
    process.exitCode = 1;
    console.error(`Performance budget exceeded: ${command} took ${duration}ms`);
  }
});
```

**Distributed tracing integration.** Attach trace IDs to the message context at the `start` channel, propagate them through async operations, and export spans to OpenTelemetry or Jaeger at the `end` channel. The tracing concern stays completely outside your business code.

**Health checks.** Aggregate channel events to expose a health endpoint or periodic summary — request counts, error rates, p99 latencies — all derived from the same diagnostic data your tracing uses.

## Conclusion

`diagnostics_channel` is one of the most underused modules in Node.js. For CLI tool authors, it provides a clean separation between what your tool does and how you observe it. The zero-cost-when-idle design means you can instrument aggressively in development and ship the same code to production with confidence. No dependencies, no monkey-patching, no runtime overhead when monitoring is off. It is the observability primitive that Node.js has needed for years — and it is already built in.
