# Node.js 22 Features Every CLI Developer Should Know

Node.js 22 landed with a wave of changes that directly impact how we build command-line tools. If you're still writing CLIs the way you did in Node 18 or 20, you're leaving performance, security, and developer experience on the table. Here are the features that matter most for CLI development — and how to use them today.

## 1. ESM by Default: The Migration Is Over

Node.js 22 finally makes ECMAScript Modules the default module system. When your `package.json` contains `"type": "module"` (which is now the assumed default for new projects), all `.js` files are treated as ESM. No more `.mjs` extensions. No more `--experimental-modules` flags.

For CLI developers, this means you can write your tools using standard `import`/`export` syntax without any friction:

```js
import { parseArgs } from 'node:util';
import { readFile } from 'node:fs/promises';

const { values } = parseArgs({
  options: {
    config: { type: 'string', short: 'c' },
    verbose: { type: 'boolean', short: 'v' },
  },
});
```

If you maintain a CLI that still uses CommonJS, Node 22 won't break it — `require()` still works. But new tools should be ESM-first. The ecosystem has caught up. Commander, chalk, ora, inquirer — all ship ESM now. The biggest practical win: top-level `await` works everywhere, which is a game-changer for CLIs that need to do async setup before parsing arguments.

## 2. Built-in Test Runner: No More devDependencies Bloat

The `node:test` module, stable since Node 20, received significant improvements in Node 22. The test runner now supports snapshot testing, better `--watch` integration, and improved reporting. For CLI tool authors, this eliminates the need for Jest or Vitest in smaller projects.

```js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';

describe('my-cli', () => {
  test('prints version with --version flag', async () => {
    const { stdout } = await new Promise((resolve, reject) => {
      execFile('node', ['./bin/cli.js', '--version'], (err, stdout, stderr) => {
        if (err) reject(err);
        else resolve({ stdout, stderr });
      });
    });
    assert.match(stdout, /^\d+\.\d+\.\d+/);
  });
});
```

Run it with `node --test`. No config files. No test framework to install. For CLI tools that need to ship lean and keep their dependency tree minimal, this is significant. The snapshot testing support is particularly useful for CLI output regression testing — capture the exact terminal output of your commands and detect unintended changes automatically.

## 3. WebSocket Client: Real-time CLI Dashboards

Node.js 22 ships a built-in WebSocket client (no longer behind a flag). This opens the door for CLI tools that stream real-time data without pulling in `ws` or `socket.io-client`:

```js
const ws = new WebSocket('wss://api.example.com/stream');

ws.addEventListener('message', (event) => {
  const data = JSON.parse(event.data);
  process.stdout.write(`\r${data.metric}: ${data.value}`);
});
```

Think log tailers, deployment monitors, CI dashboards, or stock tickers — all built with zero external dependencies for the WebSocket layer. The implementation follows the browser-standard `WebSocket` API, so the code is portable between Node.js CLIs and web frontends.

## 4. Glob in `node:fs`: Drop the glob Package

The `fs.glob()` and `fs.globSync()` functions are now stable in Node 22. For CLI tools that need to find files by pattern — linters, formatters, build tools, code generators — you no longer need the `glob` or `fast-glob` npm packages:

```js
import { glob } from 'node:fs/promises';

const files = [];
for await (const entry of glob('src/**/*.ts')) {
  files.push(entry);
}
console.log(`Found ${files.length} TypeScript files`);
```

The built-in implementation supports standard glob patterns including `**` for recursive matching, `{a,b}` brace expansion, and `!` negation. Performance is competitive with `fast-glob` for most use cases. One fewer dependency means one fewer supply-chain risk, one fewer thing to audit, and a faster `npm install` for your users.

## 5. Permissions Model: Sandboxed CLI Execution

Node.js 22 stabilizes the experimental permissions model that lets you restrict what your CLI process can do. This is critical for CLI tools that execute user-provided input or run in CI environments:

```bash
node --permission --allow-fs-read=/app/config --allow-fs-write=/app/output ./cli.js
```

You can restrict filesystem access, child process spawning, and worker thread creation. For CLI tool authors, this provides a security story you can actually sell to enterprise users: "This tool can only read from your project directory and write to the output folder. It cannot access your home directory, spawn shells, or make network requests."

The permission checks throw `ERR_ACCESS_DENIED` errors that you can catch and handle gracefully:

```js
try {
  await fs.readFile('/etc/passwd');
} catch (err) {
  if (err.code === 'ERR_ACCESS_DENIED') {
    console.error('Insufficient permissions. Run with --allow-fs-read=/etc');
    process.exit(1);
  }
}
```

## 6. Stable Watch Mode: Instant Dev Feedback

The `--watch` flag is stable in Node 22 and works well enough to replace `nodemon` for most CLI development workflows:

```bash
node --watch ./bin/cli.js serve --port 3000
```

When any imported file changes, Node restarts the process automatically. For CLI tool development, this means you can edit your source code and immediately see the effect without manually re-running the command. Combined with `--watch-path` to narrow the scope, it is fast and reliable:

```bash
node --watch --watch-path=./src --watch-path=./lib ./bin/cli.js
```

There is also `--watch-preserve-output` to keep the terminal history instead of clearing it on each restart. For building CLIs that themselves serve or watch (dev servers, file watchers, build tools), this saves you from depending on `chokidar` or `nodemon` during development.

## 7. `import.meta.filename` and `import.meta.dirname`

These two properties finally kill the most annoying ESM migration pain point. In CommonJS, `__filename` and `__dirname` were global. In ESM, they didn't exist, forcing developers to write this ugly workaround:

```js
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
```

In Node.js 22, just use them directly:

```js
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const pkg = JSON.parse(
  readFileSync(join(import.meta.dirname, '..', 'package.json'), 'utf8')
);
console.log(`${pkg.name} v${pkg.version}`);
```

For CLI developers, this matters because nearly every CLI tool needs to resolve paths relative to itself — finding template files, reading default configs, locating assets. `import.meta.dirname` makes ESM feel as natural as CommonJS ever did.

## Putting It All Together

Here is what a modern Node.js 22 CLI entry point looks like when you combine these features:

```js
#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { glob } from 'node:fs/promises';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const pkg = JSON.parse(
  await readFile(join(import.meta.dirname, '..', 'package.json'), 'utf8')
);

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    version: { type: 'boolean', short: 'v' },
    pattern: { type: 'string', short: 'p', default: '**/*.js' },
  },
});

if (values.version) {
  console.log(pkg.version);
  process.exit(0);
}

const files = [];
for await (const file of glob(values.pattern)) {
  files.push(file);
}

console.log(`Processing ${files.length} files...`);
```

Zero dependencies. Full ESM. Top-level await. Built-in glob. Clean path resolution. This is what Node.js 22 makes possible for CLI tools.

The direction is clear: Node.js is absorbing the functionality that previously required a handful of npm packages. Every dependency you can drop is a dependency you don't have to maintain, audit, or worry about in a supply chain attack. For CLI developers shipping tools to thousands of users, that trade-off matters enormously.

Start your next CLI project on Node 22. Set `"engines": { "node": ">=22" }` in your `package.json`. Use the built-in features. Ship less code. Sleep better.
