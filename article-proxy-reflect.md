# JavaScript Proxy and Reflect for CLI Tool Internals

Modern CLI tools built with Node.js often juggle complex configuration objects, lazy-loaded modules, and state that needs validation at every turn. JavaScript's `Proxy` and `Reflect` APIs give you fine-grained control over object behavior without polluting your business logic. This article walks through practical patterns for using Proxy traps and the Reflect API inside CLI tool internals — from config management to reactive state.

## Why Proxy and Reflect Matter for CLI Tools

CLI tools are deceptively stateful. A typical tool loads configuration from multiple sources (defaults, config files, environment variables, flags), validates values on the fly, and may lazy-load expensive modules only when a subcommand actually needs them. Traditionally you handle this with getter/setter methods or validation functions scattered across your codebase. Proxy lets you intercept fundamental operations on objects — property access, assignment, deletion, enumeration — in a single, centralized handler. Reflect provides the default behavior for each of those operations, so your traps can augment rather than replace normal object semantics.

## Proxy Traps for Config Objects

Configuration is the backbone of any CLI tool. Users pass flags, set environment variables, and edit config files. You need a single object that merges all of these and behaves predictably.

```javascript
function createConfig(defaults, overrides) {
  const merged = { ...defaults, ...overrides };

  return new Proxy(merged, {
    get(target, prop, receiver) {
      if (!(prop in target)) {
        const suggestion = Object.keys(target).find(
          (k) => k.toLowerCase() === String(prop).toLowerCase()
        );
        if (suggestion) {
          throw new Error(
            `Unknown config key "${String(prop)}". Did you mean "${suggestion}"?`
          );
        }
        throw new Error(`Unknown config key "${String(prop)}".`);
      }
      return Reflect.get(target, prop, receiver);
    },

    set(target, prop, value, receiver) {
      if (!(prop in target)) {
        throw new Error(`Cannot add unknown config key "${String(prop)}".`);
      }
      return Reflect.set(target, prop, value, receiver);
    },
  });
}

const config = createConfig(
  { verbose: false, output: "json", timeout: 5000 },
  { verbose: true }
);

console.log(config.verbose); // true
config.timeout = 10000; // works
config.timout = 10000; // throws: Did you mean "timeout"?
```

The `get` trap catches typos before they become silent `undefined` bugs. The `set` trap prevents config pollution. Both traps delegate to `Reflect` for the actual operation, preserving normal behavior when the key is valid.

## Lazy Loading with the Get Trap

CLI tools often register dozens of subcommands, but a user only runs one per invocation. Loading every subcommand module at startup wastes time. A Proxy with a `get` trap can defer `require()` calls until the moment a command is actually accessed.

```javascript
function lazyModules(moduleMap) {
  const cache = {};

  return new Proxy(moduleMap, {
    get(target, prop) {
      if (!(prop in target)) return undefined;

      if (!cache[prop]) {
        cache[prop] = require(target[prop]);
      }
      return cache[prop];
    },
  });
}

const commands = lazyModules({
  init: "./commands/init.js",
  build: "./commands/build.js",
  deploy: "./commands/deploy.js",
  lint: "./commands/lint.js",
});

// Nothing is loaded yet.
// Only when the user runs "build":
const buildCmd = commands.build; // require() fires now
buildCmd.execute();
```

The first access triggers the `require()`, and subsequent accesses hit the cache. Startup stays fast regardless of how many commands you register.

## Validation with the Set Trap

User input is unreliable. When your CLI parses flags into a state object, you want type and range checks on every assignment — not just at parse time, but any time the value changes during execution.

```javascript
const schema = {
  port: (v) => Number.isInteger(v) && v > 0 && v < 65536,
  host: (v) => typeof v === "string" && v.length > 0,
  retries: (v) => Number.isInteger(v) && v >= 0 && v <= 10,
};

function createValidatedState(initial, schema) {
  return new Proxy({ ...initial }, {
    set(target, prop, value) {
      const validator = schema[prop];
      if (validator && !validator(value)) {
        throw new TypeError(
          `Invalid value for "${String(prop)}": ${JSON.stringify(value)}`
        );
      }
      return Reflect.set(target, prop, value);
    },
  });
}

const state = createValidatedState(
  { port: 3000, host: "localhost", retries: 3 },
  schema
);

state.port = 8080; // fine
state.port = -1; // throws TypeError
state.retries = 99; // throws TypeError
```

Every mutation is guarded. You never need to remember to call a `validate()` function — the proxy enforces it automatically.

## Logging Property Access

Debugging CLI tools often means figuring out which config values were actually read during a run. A `get` trap can log every access without changing any consuming code.

```javascript
function withAccessLog(target, label = "access") {
  const log = [];

  const proxy = new Proxy(target, {
    get(target, prop, receiver) {
      if (prop === "__accessLog") return log;
      log.push({ key: String(prop), time: Date.now() });
      return Reflect.get(target, prop, receiver);
    },
  });

  return proxy;
}

const config = withAccessLog({ output: "json", verbose: true, color: true });

// ... run the tool ...
doWork(config);

// After execution, inspect what was touched:
console.log(config.__accessLog);
// [{ key: "output", time: ... }, { key: "verbose", time: ... }]
```

This is invaluable for trimming dead config options or understanding execution paths in complex tools.

## Building Reactive CLI State

Some CLI tools run long-lived processes — watchers, dev servers, interactive prompts. Reactive state lets you trigger side effects when values change, similar to how frontend frameworks work.

```javascript
function reactiveState(initial, watchers = {}) {
  return new Proxy({ ...initial }, {
    set(target, prop, value, receiver) {
      const oldValue = target[prop];
      const result = Reflect.set(target, prop, value, receiver);

      if (oldValue !== value && watchers[prop]) {
        watchers[prop](value, oldValue);
      }

      return result;
    },
  });
}

const state = reactiveState(
  { status: "idle", connections: 0 },
  {
    status(newVal, oldVal) {
      process.stdout.write(`\r[${newVal.toUpperCase()}] (was: ${oldVal})`);
    },
    connections(newVal) {
      if (newVal > 100) {
        console.warn("\nWarning: connection count exceeding threshold");
      }
    },
  }
);

state.status = "running"; // prints: [RUNNING] (was: idle)
state.connections = 101; // prints warning
```

The watchers fire only when values actually change, and they receive both the new and old values. This pattern keeps side-effect logic cleanly separated from state mutation.

## The Reflect API: Why It Matters

Throughout every example above, `Reflect.get`, `Reflect.set`, and other `Reflect` methods appear instead of direct property access like `target[prop]`. This is deliberate. `Reflect` methods return booleans indicating success or failure (critical for `set` traps, which must return a boolean), correctly forward the receiver for inherited properties, and mirror every Proxy trap one-to-one. Using `Reflect` inside traps is the idiomatic pattern — it preserves the default behavior your trap is wrapping and avoids subtle bugs with prototype chains and strict mode.

## Conclusion

Proxy and Reflect are not just academic curiosities. For CLI tool internals, they solve real problems: typo-proof configuration, zero-cost lazy loading, automatic validation, transparent logging, and reactive state — all without your consuming code knowing a proxy exists. The object looks and feels normal. The traps handle the rest.
