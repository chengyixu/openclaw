# JavaScript Symbols for CLI Tool APIs

Symbols are one of JavaScript's most underused primitives, yet they solve real architectural problems in CLI tools. If you build command-line utilities with plugin systems, middleware chains, or public APIs, Symbols give you collision-free property keys, well-defined iteration protocols, and clean extension points. This article walks through practical patterns for using Symbols in CLI tool APIs.

## What Symbols Actually Are

A Symbol is a unique, immutable primitive value. Every call to `Symbol()` produces a value that is guaranteed to never equal any other value, including another Symbol created with the same description.

```js
const a = Symbol('config');
const b = Symbol('config');
console.log(a === b); // false
```

This uniqueness is the foundation of everything that follows. In a CLI tool where users install third-party plugins, two plugins can never accidentally overwrite each other's Symbol-keyed properties on a shared object.

## Well-Known Symbols: Making Your Objects Speak the Language

JavaScript defines several well-known symbols that let your objects participate in built-in language protocols. For CLI tools, three stand out.

### Symbol.iterator

If your CLI tool exposes a collection — a list of parsed arguments, a set of configuration entries, a queue of tasks — implementing `Symbol.iterator` makes it work with `for...of`, spread syntax, and destructuring.

```js
class TaskQueue {
  #tasks = [];

  add(task) {
    this.#tasks.push(task);
  }

  [Symbol.iterator]() {
    let index = 0;
    const tasks = this.#tasks;
    return {
      next() {
        if (index < tasks.length) {
          return { value: tasks[index++], done: false };
        }
        return { done: true };
      }
    };
  }
}

const queue = new TaskQueue();
queue.add({ name: 'lint', cmd: 'eslint .' });
queue.add({ name: 'test', cmd: 'vitest run' });

for (const task of queue) {
  console.log(`Running: ${task.name}`);
}
```

This is cleaner than exposing a `.getTasks()` method that returns a raw array. The iterator controls what consumers see, and you can add filtering or transformation logic inside it without changing the public API.

### Symbol.toPrimitive

When your CLI objects might be coerced to strings or numbers — in log output, template literals, or comparisons — `Symbol.toPrimitive` lets you control the conversion.

```js
class CLIVersion {
  constructor(major, minor, patch) {
    this.major = major;
    this.minor = minor;
    this.patch = patch;
  }

  [Symbol.toPrimitive](hint) {
    if (hint === 'number') {
      return this.major * 10000 + this.minor * 100 + this.patch;
    }
    return `${this.major}.${this.minor}.${this.patch}`;
  }
}

const v = new CLIVersion(2, 4, 1);
console.log(`Current version: ${v}`); // "Current version: 2.4.1"
console.log(v > 20000); // true (20401 > 20000)
```

This is particularly useful in CLI tools that compare versions, format output, or serialize state. Instead of scattering `.toString()` calls throughout your codebase, the object itself knows how to present itself.

### Symbol.asyncIterator

For CLI tools that stream data — reading lines from stdin, processing log files, polling an API — `Symbol.asyncIterator` enables `for await...of` loops.

```js
class LogStream {
  constructor(filepath) {
    this.filepath = filepath;
  }

  async *[Symbol.asyncIterator]() {
    const rl = readline.createInterface({
      input: fs.createReadStream(this.filepath)
    });
    for await (const line of rl) {
      yield JSON.parse(line);
    }
  }
}
```

## Private-Like Properties with Symbols

Before private class fields (`#field`) had wide support, Symbols were the standard way to hide internal state. They remain useful when you need properties that are hidden from casual enumeration but still accessible to trusted code.

```js
const _state = Symbol('internalState');

class PluginHost {
  constructor() {
    this[_state] = { loaded: false, hooks: new Map() };
  }

  load(plugin) {
    plugin.install(this);
    this[_state].loaded = true;
  }
}
```

Symbol-keyed properties do not appear in `Object.keys()`, `JSON.stringify()`, or `for...in` loops. They are visible through `Object.getOwnPropertySymbols()`, so they are not truly private, but they are invisible to code that is not explicitly looking for them. For CLI tools where you hand objects to user-supplied plugins, this provides a practical layer of encapsulation.

## Symbol.for: Global Registries for Plugin APIs

`Symbol.for(key)` creates or retrieves a Symbol from a global registry. Unlike `Symbol()`, calling `Symbol.for('myapp.hook')` twice returns the same Symbol. This is essential for cross-package communication in CLI tools.

```js
// In your CLI framework package
const HOOKS = {
  beforeRun: Symbol.for('mycli.hooks.beforeRun'),
  afterRun: Symbol.for('mycli.hooks.afterRun'),
  onError: Symbol.for('mycli.hooks.onError'),
};

// In a third-party plugin (separate npm package)
export default {
  [Symbol.for('mycli.hooks.beforeRun')](ctx) {
    ctx.startTime = Date.now();
  },
  [Symbol.for('mycli.hooks.afterRun')](ctx) {
    const duration = Date.now() - ctx.startTime;
    console.log(`Command took ${duration}ms`);
  }
};
```

The plugin does not need to import the framework's constants. It only needs to agree on the string key. This decoupling is powerful: plugins can be written without a direct dependency on the framework package, reducing version conflicts and bundle size.

Namespace your `Symbol.for` keys with a prefix like `mycli.` to avoid collisions with other libraries using the global registry.

## Building a Plugin API with Symbols

Here is a complete pattern for a CLI tool that discovers and runs plugins using Symbols.

```js
const PLUGIN_NAME = Symbol.for('mycli.plugin.name');
const PLUGIN_INIT = Symbol.for('mycli.plugin.init');
const PLUGIN_COMMANDS = Symbol.for('mycli.plugin.commands');

class CLI {
  #plugins = [];

  use(plugin) {
    if (typeof plugin[PLUGIN_INIT] === 'function') {
      plugin[PLUGIN_INIT](this);
    }
    this.#plugins.push(plugin);
  }

  getCommands() {
    return this.#plugins.flatMap(p => p[PLUGIN_COMMANDS] || []);
  }

  listPlugins() {
    return this.#plugins.map(p => p[PLUGIN_NAME] || 'unnamed');
  }
}

// Plugin definition
const gitPlugin = {
  [PLUGIN_NAME]: 'git-helpers',
  [PLUGIN_INIT](cli) {
    console.log('Git plugin loaded');
  },
  [PLUGIN_COMMANDS]: [
    { name: 'git-status', handler: () => execSync('git status') },
    { name: 'git-diff', handler: () => execSync('git diff --stat') },
  ]
};
```

This approach has three advantages over string-keyed conventions like `plugin.name` or `plugin.init`. First, there is zero risk of collision with user data properties. Second, the Symbol keys do not pollute `Object.keys()` output, keeping serialization clean. Third, the global registry means plugins and the framework can coordinate without sharing a module import.

## When Not to Use Symbols

Symbols are not serializable. `JSON.stringify()` silently drops Symbol-keyed properties. If your CLI tool persists configuration to disk, use string keys for anything that needs to survive serialization. Keep Symbols for runtime-only concerns: hooks, internal state, protocol implementation.

Symbols also make debugging harder if overused. A Symbol description is just a label — it carries no type information. Use descriptive strings in `Symbol()` and `Symbol.for()` calls, and document your Symbol keys in your API reference.

## Summary

Symbols solve specific, recurring problems in CLI tool design. Use well-known symbols to make your objects work naturally with language features. Use `Symbol()` for internal properties you want hidden from enumeration. Use `Symbol.for()` to build plugin registries that work across package boundaries. These patterns produce APIs that are harder to break accidentally and easier to extend intentionally.
