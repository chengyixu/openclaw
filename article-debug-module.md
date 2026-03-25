# The debug Module: Namespaced Logging for CLI Tools

If you have ever worked on a Node.js CLI tool or library, you know the pain of `console.log` debugging. You scatter log statements everywhere during development, then scramble to remove them before shipping. The `debug` module solves this problem elegantly: it gives you namespaced, togglable log output that stays in your code permanently but only appears when you ask for it.

## Getting Started

Install it like any other package:

```bash
npm install debug
```

Basic usage takes exactly two lines:

```js
const debug = require('debug')('myapp');

debug('Server starting on port %d', 3000);
```

Running `node app.js` produces no output. The log is silent by default. To see it, set the `DEBUG` environment variable:

```bash
DEBUG=myapp node app.js
```

Now the message appears, prefixed with the namespace and colored for visibility. This opt-in design is what makes `debug` fundamentally different from `console.log` — your logging statements are always present in the code but invisible unless explicitly activated.

## Namespace Patterns

Namespaces are where `debug` truly shines. In a real project, you do not have a single concern. You have HTTP handling, database queries, authentication, caching, and more. Each gets its own namespace:

```js
const dbDebug = require('debug')('myapp:db');
const httpDebug = require('debug')('myapp:http');
const authDebug = require('debug')('myapp:auth');
const cacheDebug = require('debug')('myapp:cache');

dbDebug('Connected to PostgreSQL');
httpDebug('GET /api/users — 200 OK');
authDebug('Token validated for user %s', userId);
cacheDebug('Cache miss for key %s', cacheKey);
```

The colon-separated convention is not enforced by the library, but it is the universal standard. It enables powerful wildcard filtering through the `DEBUG` variable:

```bash
# Show everything
DEBUG=myapp:* node app.js

# Show only database logs
DEBUG=myapp:db node app.js

# Show database and auth logs
DEBUG=myapp:db,myapp:auth node app.js

# Show everything except cache
DEBUG=myapp:*,-myapp:cache node app.js
```

That last pattern — the exclusion with a leading minus — is especially useful. You can enable broad logging and surgically remove the noisy parts.

## Enabling via the DEBUG Environment Variable

The `DEBUG` variable supports full glob-style matching. A few patterns worth memorizing:

- `*` — matches everything, including third-party libraries that use `debug` (Express, Mocha, Socket.io, and hundreds more)
- `myapp:*` — matches all namespaces starting with `myapp:`
- `express:*` — reveals Express internals, useful when diagnosing middleware ordering issues
- `myapp:db,express:router` — comma-separated for multiple specific namespaces

You can also enable debug programmatically, which is handy for CLI tools that accept a `--verbose` flag:

```js
const debug = require('debug');

if (process.argv.includes('--verbose')) {
  debug.enable('mytool:*');
}
```

To disable all logging programmatically:

```js
debug.disable();
```

## Colors and Formatters

Each namespace gets a unique color automatically. When you have five namespaces active, you can visually distinguish them at a glance in the terminal. The library cycles through a curated palette that remains readable on both light and dark terminal backgrounds.

The module supports printf-style format specifiers:

```js
debug('Processing %d items in %dms', items.length, elapsed);
debug('User object: %O', userObj);   // Pretty-print an object (multi-line)
debug('Compact: %o', userObj);       // Compact single-line object
debug('String value: %s', name);
```

The `%O` and `%o` formatters are particularly valuable. They handle circular references gracefully and produce output that is actually readable, unlike `JSON.stringify` which throws on circular structures.

You can also define custom formatters:

```js
const debug = require('debug');

debug.formatters.h = (v) => {
  return v.toString('hex');
};

const dbg = debug('myapp:crypto');
dbg('Buffer contents: %h', someBuffer);
```

## Browser vs Node

The `debug` module works in both environments, but the mechanism differs. In Node.js, it writes to `stderr` and reads from the `DEBUG` environment variable. In the browser, it writes to the browser console and reads from `localStorage`:

```js
// In the browser console:
localStorage.debug = 'myapp:*';
```

After setting this and refreshing the page, all matching debug output appears in the browser's developer console with color coding via CSS. This makes `debug` one of the few logging libraries that provides a genuinely consistent experience across both runtimes.

For bundlers like webpack or Vite, the module is lightweight enough (under 5 KB) that including it in a browser bundle carries negligible cost.

## Comparison with Pino and Winston

Pino and Winston are full-featured logging frameworks. They handle log levels, transports (file, HTTP, syslog), structured JSON output, log rotation, and more. They are built for production observability.

`debug` is none of those things, and that is its strength.

| Feature | debug | Pino | Winston |
|---------|-------|------|---------|
| Log levels | No | Yes | Yes |
| Structured JSON | No | Yes | Yes |
| File transports | No | Yes | Yes |
| Namespacing | Yes (core feature) | Limited | Limited |
| Zero-config | Yes | Mostly | No |
| Bundle size | ~5 KB | ~60 KB | ~200 KB+ |
| Performance overhead when disabled | Near zero | Low | Moderate |

Pino is the performance champion for production logging — it uses worker threads for serialization and can handle millions of log lines without blocking the event loop. Winston is the kitchen-sink option with dozens of community transports.

But neither of them is designed for what `debug` does. They are production loggers. `debug` is a development and library debugging tool.

## When to Use debug vs a Full Logger

Use `debug` when:

- **You are building a library or npm package.** Your users should not see your internal logs unless they ask for them. Express, Mongoose, Socket.io, and Koa all use `debug` for this reason.
- **You are building a CLI tool.** Users can enable verbose output with `DEBUG=mytool:* mytool build` without you implementing a custom verbosity system.
- **You want permanent diagnostic instrumentation.** Unlike `console.log`, debug statements are meant to stay in shipped code. They cost nothing when disabled.
- **You need to debug third-party code.** Setting `DEBUG=*` reveals internal logging from every dependency that uses the module.

Use Pino or Winston when:

- **You need log levels** (info, warn, error, fatal) for production alerting and filtering.
- **You need structured logging** for log aggregation services like Datadog, Splunk, or the ELK stack.
- **You need transports** to write logs to files, databases, or external services.
- **You need log rotation** or retention policies.

The two approaches are not mutually exclusive. A well-architected Node.js application often uses both: `debug` for low-level diagnostic tracing during development, and Pino for structured production logs that feed into monitoring dashboards.

## Practical Pattern for CLI Tools

Here is a pattern that works well for CLI tools:

```js
const createDebug = require('debug');
const log = createDebug('mytool:core');
const logFs = createDebug('mytool:fs');
const logNet = createDebug('mytool:net');

// In your CLI entry point:
if (argv.verbose) {
  createDebug.enable('mytool:*');
}

log('Config loaded from %s', configPath);
logFs('Reading %d files from %s', files.length, dir);
logNet('POST %s — %d %s', url, res.status, res.statusText);
```

This gives users granular control. They can enable `mytool:net` alone to diagnose network issues without drowning in filesystem noise.

## Final Thoughts

The `debug` module has been downloaded over a billion times for a reason. It does one thing — namespaced, togglable logging — and does it perfectly. It weighs almost nothing, requires zero configuration, and works identically in Node.js and the browser. For CLI tools and libraries, it is the right default choice. Reach for Pino or Winston when you need production-grade logging infrastructure, but start with `debug` for everything else.
