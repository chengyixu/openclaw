# Node.js vm Module: Running User Code Safely in CLI Tools

The Node.js `vm` module lets you compile and execute JavaScript within isolated V8 contexts. For CLI tool authors who need to run user-provided code — think plugin systems, configuration files, or template engines — `vm` offers a middle ground between the danger of raw `eval()` and the overhead of spawning child processes. But its security model is nuanced, and misunderstanding it has led to countless vulnerabilities in production software.

## The Core API: Contexts and Scripts

The `vm` module revolves around two concepts: **scripts** and **contexts**. A script is compiled JavaScript. A context is the global environment in which that script runs.

```js
const vm = require('node:vm');

const context = vm.createContext({
  console,
  result: null,
});

const code = `result = 2 + 2;`;
vm.runInContext(code, context);

console.log(context.result); // 4
```

`vm.createContext()` takes a plain object and turns it into a V8 context. Whatever properties you put on that object become the global variables available to the sandboxed code. The sandboxed script cannot access `require`, `process`, `fs`, or anything else unless you explicitly pass it in.

`vm.runInContext()` is the convenience method. Under the hood, it creates a `vm.Script`, compiles the code, and runs it in the given context. For repeated execution, you can compile once and run many times:

```js
const script = new vm.Script('counter += 1;');
const ctx = vm.createContext({ counter: 0 });

script.runInContext(ctx);
script.runInContext(ctx);
console.log(ctx.counter); // 2
```

This is significantly faster when executing the same code repeatedly — the V8 compilation step happens only once.

## The Script and Module Classes

`vm.Script` handles CommonJS-style code blocks. You pass it a string of JavaScript, and it compiles it into a reusable unit.

```js
const script = new vm.Script('Math.sqrt(x)', {
  filename: 'user-plugin.js', // shows up in stack traces
  timeout: 1000,              // kill after 1 second
});

const ctx = vm.createContext({ x: 144 });
const result = script.runInContext(ctx);
// result === 12
```

The `timeout` option is critical for CLI tools. Without it, a user could submit `while(true){}` and hang your process forever.

`vm.Module` (still experimental as of Node.js 22) brings ESM support. It allows you to create synthetic modules and link them together:

```js
const mod = new vm.SourceTextModule('export const value = 42;', {
  context: vm.createContext({}),
});

await mod.link(() => {});
await mod.evaluate();
console.log(mod.namespace.value); // 42
```

For CLI tools that need to support modern `import`/`export` syntax in user plugins, `vm.Module` is the path forward, though its experimental status means the API may shift.

## Building a Plugin System

A practical use case: your CLI tool lets users write transformation plugins.

```js
const vm = require('node:vm');
const fs = require('node:fs');

function loadPlugin(filePath, api) {
  const code = fs.readFileSync(filePath, 'utf-8');
  const sandbox = vm.createContext({
    module: { exports: {} },
    exports: {},
    api,               // your tool's public API
    console,           // allow logging
    setTimeout,        // allow async patterns
    Buffer,            // allow binary work
  });

  const script = new vm.Script(code, {
    filename: filePath,
    timeout: 5000,
  });

  script.runInContext(sandbox);
  return sandbox.module.exports;
}

const plugin = loadPlugin('./user-plugin.js', {
  transform(data) { return data.toUpperCase(); },
});

plugin.run(); // user-defined function
```

You control exactly what the plugin can access. No file system. No network. No process control. The plugin gets only the `api` object you hand it, plus basic utilities you choose to include.

## Security Limitations: vm Is Not a Sandbox

Here is the part that matters most, and the part most developers get wrong: **the `vm` module does not provide security isolation**. The Node.js documentation says this explicitly. A determined attacker can escape the context.

The classic escape:

```js
const vm = require('node:vm');
const ctx = vm.createContext({});

vm.runInContext(`
  const ForeignObject = this.constructor;
  const ForeignFunction = ForeignObject.constructor;
  const process = ForeignFunction("return process")();
  process.exit(1);
`, ctx);
```

By traversing the prototype chain, sandboxed code reaches the outer realm's `Function` constructor, which runs in the main context. From there, it accesses `process`, `require`, and everything else.

Mitigations exist — you can freeze prototypes, use `Object.create(null)` for the sandbox, or strip constructor references — but they are fragile. Every new V8 feature potentially introduces a new escape vector.

**For CLI tools where the user is also the operator** (running their own plugins on their own machine), `vm` is perfectly adequate. The threat model is accidental damage, not adversarial exploitation.

**For multi-tenant execution or untrusted code**, `vm` alone is insufficient. You need stronger isolation.

## Comparison with worker_threads

`worker_threads` provides OS-level thread isolation with separate V8 instances:

| Feature | vm | worker_threads |
|---|---|---|
| Isolation level | Same process, same thread | Same process, separate thread |
| Memory | Shared heap (escapable) | Separate heap, explicit sharing via SharedArrayBuffer |
| Startup cost | Microseconds | Milliseconds |
| Communication | Direct object access | Message passing (structured clone) |
| Security | Escapable | Harder to escape, but still same process |
| Timeout support | Built-in `timeout` option | Must implement via `worker.terminate()` |

For true sandboxing, combine `worker_threads` with restricted permissions. Node.js 20+ offers the experimental `--experimental-permission` flag, which restricts file system and child process access at the process level. Running user code inside a worker thread with permission restrictions approaches genuine isolation.

For maximum security, spawn a child process with restricted OS-level permissions, or use a WASM-based sandbox like Wasmer or isolated-vm (a popular npm package that uses V8 isolates without sharing the heap).

## Practical Recommendations for CLI Tool Authors

**Use `vm` when** your users are writing local plugins or config files and the threat is accidental infinite loops or variable collisions, not malicious exploitation. Set timeouts. Freeze what you can. Keep the sandbox surface area minimal.

**Use `worker_threads` when** you need CPU isolation or want to prevent a plugin crash from taking down your main process. The overhead is small, and `worker.terminate()` gives you a reliable kill switch.

**Use `isolated-vm` or child processes when** you are running code from untrusted sources. The performance cost is real, but the security gap in `vm` is well-documented and routinely exploited.

The `vm` module remains one of Node.js's most useful and most misunderstood tools. Used correctly — with clear boundaries and honest threat modeling — it is the fastest way to give your CLI tool a plugin system that feels native without opening the door to chaos.
