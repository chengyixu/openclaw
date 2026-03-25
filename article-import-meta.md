# import.meta in Node.js: ESM Metadata Every CLI Developer Needs

If you have migrated a Node.js CLI tool from CommonJS to ES modules, you have almost certainly hit the moment where `__dirname` and `__filename` stop working. The error is blunt: `ReferenceError: __dirname is not defined in ES module scope`. The replacement lives in a single object you already have access to — `import.meta`.

This article walks through every property and method on `import.meta` that matters for CLI development, with practical patterns you can drop straight into production code.

## What is import.meta?

`import.meta` is a host-provided object available inside any ES module. The ECMAScript specification defines the mechanism, but the actual properties are determined by the runtime. In Node.js, the object carries metadata about the current module — its URL, its filesystem path, and a resolution function for finding other modules relative to it.

Because `import.meta` only exists inside ES modules (files with `.mjs` extensions or `.js` files in packages where `"type": "module"` is set in `package.json`), attempting to reference it in a CommonJS file will throw a syntax error. There is no polyfill. You are either in ESM or you are not.

## import.meta.url

The foundational property. `import.meta.url` returns the absolute URL of the current module as a string, using the `file://` protocol on local filesystems:

```js
console.log(import.meta.url);
// file:///Users/dev/my-cli/src/index.js
```

This is a URL, not a filesystem path. That distinction matters. On Windows, the path will contain forward slashes and a leading slash before the drive letter. You should never slice or manipulate this string directly — use the `URL` constructor or `url.fileURLToPath()` instead.

A common pattern for reading a file relative to the current module:

```js
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const pkg = JSON.parse(
  readFileSync(join(__dirname, '..', 'package.json'), 'utf8')
);
```

This is the classic `__dirname` replacement pattern that appeared in every ESM migration guide starting in Node 12. It works, but Node.js has since made it unnecessary for most cases.

## import.meta.dirname and import.meta.filename

Added in Node.js 21.2 and backported to the Node 20 LTS line, these two properties eliminate the `fileURLToPath` boilerplate entirely:

```js
console.log(import.meta.filename);
// /Users/dev/my-cli/src/index.js

console.log(import.meta.dirname);
// /Users/dev/my-cli/src
```

These return plain filesystem paths — strings, not URLs. They are direct replacements for the CommonJS `__filename` and `__dirname` globals. For any CLI tool targeting Node 20.11 or later, there is no reason to keep the `fileURLToPath` dance in your codebase.

The previous file-reading example collapses to:

```js
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const pkg = JSON.parse(
  readFileSync(join(import.meta.dirname, '..', 'package.json'), 'utf8')
);
```

If you maintain a CLI that must support Node 18, you will still need the `fileURLToPath` fallback. A clean way to handle both:

```js
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const __dirname = import.meta.dirname ?? dirname(fileURLToPath(import.meta.url));
```

The nullish coalescing operator ensures you use the native property when available and fall back gracefully when it is not.

## import.meta.resolve

`import.meta.resolve(specifier)` takes a module specifier and returns the resolved URL as a string, using the same resolution algorithm Node.js applies to `import` statements. It resolves relative to the current module, not to `process.cwd()`:

```js
const resolvedUrl = import.meta.resolve('./templates/default.json');
// file:///Users/dev/my-cli/src/templates/default.json

const depUrl = import.meta.resolve('chalk');
// file:///Users/dev/my-cli/node_modules/chalk/source/index.js
```

This is synchronous as of Node 20.6 (it was previously async and returned a Promise). For CLI tools, the synchronous behavior is a significant improvement — you can use it in top-level initialization code without `await`.

A practical use case: locating bundled assets in a globally installed CLI.

```js
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const templatePath = fileURLToPath(import.meta.resolve('../assets/scaffold.tar.gz'));
const buffer = readFileSync(templatePath);
```

Because `import.meta.resolve` follows the Node resolution algorithm, it respects `exports` maps in `package.json`, conditional exports, and all the machinery that makes `node_modules` resolution work. This makes it far more reliable than manually concatenating paths when you need to locate files inside dependencies.

## Detecting if the Current Module is the Entry Point

In CommonJS, the idiomatic check for whether a file is being run directly is `require.main === module`. ESM has no equivalent global, but `import.meta.url` gives you what you need:

```js
import { argv } from 'node:process';
import { fileURLToPath } from 'node:url';

const isMain = fileURLToPath(import.meta.url) === fileURLToPath(`file://${argv[1]}`);

if (isMain) {
  run();
}
```

A simpler approach that works reliably in Node 20.11 and later:

```js
if (import.meta.filename === process.argv[1]) {
  run();
}
```

This pattern is essential for CLI tools that double as importable libraries. You want `my-tool` to execute when called from the command line but export its functions cleanly when imported by another module.

## Putting It All Together: A CLI Skeleton

Here is a minimal but production-ready CLI entry point using every `import.meta` feature discussed:

```js
#!/usr/bin/env node

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Package metadata using import.meta.dirname
const pkg = JSON.parse(
  readFileSync(join(import.meta.dirname, '..', 'package.json'), 'utf8')
);

// Resolve a bundled template using import.meta.resolve
const defaultConfig = JSON.parse(
  readFileSync(new URL(import.meta.resolve('./defaults.json')), 'utf8')
);

// CLI entry point guard using import.meta.filename
function run(args) {
  console.log(`${pkg.name} v${pkg.version}`);
  // CLI logic here
}

if (import.meta.filename === process.argv[1]) {
  run(process.argv.slice(2));
}

export { run };
```

No `fileURLToPath` imports. No `dirname` wrappers. No `require.main` checks. Every piece of module metadata comes directly from `import.meta`.

## Summary

The `import.meta` object in Node.js provides four properties and one method that cover nearly every metadata need in CLI development:

- **`import.meta.url`** — the module's absolute URL; the foundation everything else builds on.
- **`import.meta.filename`** — the module's absolute filesystem path; replaces `__filename`.
- **`import.meta.dirname`** — the module's directory path; replaces `__dirname`.
- **`import.meta.resolve()`** — synchronous module resolution; finds files relative to the module, not `cwd`.
- **Entry point detection** — comparing `import.meta.filename` to `process.argv[1]` replaces `require.main === module`.

If your CLI targets Node 20.11 or later, `import.meta` gives you everything CommonJS had and more, with cleaner syntax and no shims required. If you are still reaching for `fileURLToPath` and `dirname` in 2026, it is time to update.
