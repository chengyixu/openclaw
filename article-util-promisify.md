# util.promisify: Convert Callback APIs for Modern CLI Tools

Node.js was built on callbacks. For years, every asynchronous operation followed the same pattern: pass a function as the last argument, receive an error as the first parameter, and nest your logic deeper with every step. That era is over. Modern JavaScript runs on Promises and async/await, and `util.promisify` is the bridge that connects legacy callback-based APIs to the clean, linear code developers expect today.

If you build CLI tools, background workers, or any Node.js application that touches the filesystem, spawns processes, or calls older libraries, `util.promisify` is essential knowledge. This article covers what it does, the most common conversions you will encounter, how to handle non-standard APIs with custom promisify symbols, and when to skip promisify entirely in favor of native promise-based alternatives.

## What util.promisify Actually Does

`util.promisify` takes a function that follows the Node.js callback convention — where the last argument is a callback of the form `(error, result)` — and returns a new function that returns a Promise instead.

```javascript
const { promisify } = require('node:util');
const { exec } = require('node:child_process');

const execAsync = promisify(exec);

async function getNodeVersion() {
  const { stdout } = await execAsync('node --version');
  return stdout.trim();
}
```

Without promisify, this same operation requires either nesting callbacks or manually wrapping the call in `new Promise()`. Promisify eliminates that boilerplate. It reads the function signature, expects the standard `(err, value)` callback pattern, and wraps the call in a Promise that rejects on error and resolves on success.

## Common Conversions

### child_process.exec

This is the single most common promisify target in CLI tool development. The callback version of `exec` returns both `stdout` and `stderr`, and promisify handles this correctly — the resolved value is an object with both properties.

```javascript
const { promisify } = require('node:util');
const { exec, execFile } = require('node:child_process');

const execAsync = promisify(exec);
const execFileAsync = promisify(execFile);

async function getDiskUsage() {
  const { stdout } = await execAsync('df -h /');
  return stdout;
}

async function listFiles(dir) {
  const { stdout } = await execFileAsync('ls', ['-la', dir]);
  return stdout.split('\n');
}
```

### fs.readFile and fs.writeFile

The classic filesystem operations are straightforward conversions:

```javascript
const { promisify } = require('node:util');
const fs = require('node:fs');

const readFile = promisify(fs.readFile);
const writeFile = promisify(fs.writeFile);
const mkdir = promisify(fs.mkdir);
const stat = promisify(fs.stat);

async function loadConfig(path) {
  const raw = await readFile(path, 'utf-8');
  return JSON.parse(raw);
}
```

However, for filesystem operations specifically, there is a better option — more on that below.

### glob (Third-Party)

Older versions of the `glob` package used callbacks. Promisify worked perfectly:

```javascript
const { promisify } = require('node:util');
const glob = promisify(require('glob'));

async function findMarkdownFiles(dir) {
  const files = await glob(`${dir}/**/*.md`);
  return files;
}
```

Modern versions of `glob` (v9+) return Promises natively, so promisify is no longer needed. This is a pattern you will see repeatedly: libraries migrate to native Promise support, and promisify becomes unnecessary.

### dns.lookup, crypto.randomBytes, zlib.gzip

```javascript
const { promisify } = require('node:util');
const dns = require('node:dns');
const crypto = require('node:crypto');
const zlib = require('node:zlib');

const lookup = promisify(dns.lookup);
const randomBytes = promisify(crypto.randomBytes);
const gzip = promisify(zlib.gzip);

async function resolveAndCompress(hostname) {
  const { address } = await lookup(hostname);
  const token = (await randomBytes(32)).toString('hex');
  const compressed = await gzip(Buffer.from(address));
  return { address, token, compressed };
}
```

## Custom Promisify Symbols

Not every callback function follows the standard `(err, value)` pattern. Some return multiple values, some have different argument orders, or some need special handling. Node.js handles this with `util.promisify.custom`.

When a function has a `[util.promisify.custom]` property, `util.promisify` returns that implementation instead of generating one automatically.

```javascript
const { promisify } = require('node:util');

function connectToDatabase(host, port, callback) {
  // Non-standard: callback receives (err, connection, metadata)
  // ...
}

connectToDatabase[promisify.custom] = (host, port) => {
  return new Promise((resolve, reject) => {
    connectToDatabase(host, port, (err, connection, metadata) => {
      if (err) return reject(err);
      resolve({ connection, metadata });
    });
  });
};

const connectAsync = promisify(connectToDatabase);
// Now returns { connection, metadata } as a single resolved object
```

Several built-in Node.js modules use this internally. `setTimeout` is a notable example — `const sleep = promisify(setTimeout)` works because `setTimeout` defines a custom promisify implementation that resolves after the delay without passing the timer ID.

```javascript
const { promisify } = require('node:util');
const sleep = promisify(setTimeout);

async function retryWithBackoff(fn, maxRetries = 3) {
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn();
    } catch (err) {
      if (i === maxRetries - 1) throw err;
      await sleep(1000 * Math.pow(2, i));
    }
  }
}
```

## When to Use fs/promises Instead

For filesystem operations, do not use `util.promisify`. Node.js ships `fs/promises` (stable since Node 14), which provides native Promise-based versions of every `fs` method:

```javascript
const fs = require('node:fs/promises');

async function processFile(input, output) {
  const data = await fs.readFile(input, 'utf-8');
  const transformed = data.toUpperCase();
  await fs.writeFile(output, transformed);
}
```

`fs/promises` is not simply a promisified wrapper. It is a dedicated implementation that avoids the overhead of wrapping callbacks and integrates properly with AbortController for cancellation. Always prefer it over `promisify(fs.readFile)`.

The same principle applies elsewhere. `dns.promises`, `stream/promises`, `timers/promises`, and `readline/promises` all exist as native alternatives. Check for a `/promises` subpath before reaching for promisify.

```javascript
const { setTimeout: sleep } = require('node:timers/promises');
const { pipeline } = require('node:stream/promises');
const dns = require('node:dns/promises');
```

## Async/Await Patterns for CLI Tools

When building CLI tools, promisified functions combine naturally with async/await for clean sequential logic:

```javascript
const { promisify } = require('node:util');
const { exec } = require('node:child_process');
const fs = require('node:fs/promises');

const execAsync = promisify(exec);

async function buildProject(dir) {
  console.log('Installing dependencies...');
  await execAsync('npm ci', { cwd: dir });

  console.log('Running tests...');
  const { stdout } = await execAsync('npm test', { cwd: dir });
  await fs.writeFile(`${dir}/test-results.log`, stdout);

  console.log('Building...');
  await execAsync('npm run build', { cwd: dir });
}
```

For parallel operations, combine promisified functions with `Promise.all`:

```javascript
async function gatherSystemInfo() {
  const [nodeVersion, npmVersion, gitBranch] = await Promise.all([
    execAsync('node --version').then(r => r.stdout.trim()),
    execAsync('npm --version').then(r => r.stdout.trim()),
    execAsync('git branch --show-current').then(r => r.stdout.trim()),
  ]);

  return { nodeVersion, npmVersion, gitBranch };
}
```

Error handling stays clean with try/catch instead of nested error callbacks:

```javascript
async function safeExec(command) {
  try {
    const { stdout, stderr } = await execAsync(command);
    if (stderr) console.warn(`Warning: ${stderr}`);
    return stdout;
  } catch (err) {
    console.error(`Command failed (exit ${err.code}): ${err.stderr}`);
    process.exit(1);
  }
}
```

## The Decision Framework

Use `util.promisify` when you are working with older callback-based APIs, whether built-in Node.js modules or third-party libraries that have not migrated to Promises. Check first whether a native `/promises` subpath exists — if it does, use that instead. For your own code, write Promise-returning functions from the start and skip the callback pattern entirely.

`util.promisify` is a migration tool, not a design pattern. It exists to let modern async/await code interoperate with the callback-based ecosystem that Node.js grew up on. Use it where needed, prefer native alternatives where available, and write new code that never needs it in the first place.
