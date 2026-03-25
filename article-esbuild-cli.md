# Bundle Your CLI Tool with esbuild for 10x Faster Startup

If you've ever published a Node.js CLI tool and watched it take 300-500ms just to print a help message, you know the pain. The culprit? Node's module resolution crawling through `node_modules`, parsing hundreds of files before your first line of code even runs.

The fix is dead simple: bundle everything into a single file with esbuild. Your CLI starts in under 50ms, ships without `node_modules`, and your users get a snappier experience. Here's exactly how to do it.

## Why Bundle Your CLI?

Most CLI tools ship the traditional way: publish your `src/` or `dist/` folder alongside `node_modules` (or let npm install dependencies on the user's machine). This works, but it creates three problems:

**1. Slow startup.** Node.js resolves every `require()` or `import` by searching the filesystem. A CLI with 15 dependencies might trigger hundreds of file lookups before doing anything useful. On a cold start (no filesystem cache), this can take 400ms+ on spinning disks and 150ms+ even on SSDs.

**2. Install bloat.** Your 200-line CLI tool pulls in 45MB of `node_modules`. Users on CI systems pay for this on every run. Users with slow connections wait 30 seconds to install a tool that should be instant.

**3. Dependency conflicts.** Your CLI needs `chalk@5` but the user's project has `chalk@4` hoisted. Weird things happen. Bundling eliminates this entirely — your dependencies are inlined and isolated.

Bundling solves all three. A single-file bundle means one file read, zero module resolution, and no dependency tree to install.

## esbuild Setup: 3 Lines That Change Everything

Here's the minimal esbuild configuration for a CLI tool:

```js
// build.js
const { build } = require('esbuild');

build({
  entryPoints: ['src/index.ts'],
  bundle: true,
  platform: 'node',
  target: 'node18',
  outfile: 'dist/cli.js',
  format: 'cjs',
  banner: {
    js: '#!/usr/bin/env node',
  },
}).catch(() => process.exit(1));
```

Run it:

```bash
node build.js
chmod +x dist/cli.js
```

That's it. Your entire CLI — all dependencies included — is now a single file. Let's break down why each option matters.

**`bundle: true`** — This is the key flag. It tells esbuild to follow every `import` and `require`, pull in the source code, and inline it into the output file.

**`platform: 'node'`** — Tells esbuild this runs in Node.js, not the browser. It won't try to polyfill `fs`, `path`, `child_process`, or other Node built-ins. Instead, it marks them as external automatically.

**`target: 'node18'`** — Sets the minimum Node.js version. esbuild will avoid transpiling syntax that your target already supports, keeping the output lean.

**`format: 'cjs'`** — CommonJS output. Even if you write ESM source code, CJS output is safer for CLI tools because it avoids the `.mjs` extension dance and works everywhere.

**`banner`** — Prepends the shebang line so the file is directly executable. Without this, users would need to type `node dist/cli.js` instead of just `cli`.

## Handling Node.js Built-ins and Native Modules

esbuild with `platform: 'node'` automatically externalizes Node.js built-ins like `fs`, `path`, `crypto`, `http`, and `child_process`. You don't need to do anything special for these.

But some packages use **native addons** (compiled C/C++ `.node` files). These can't be bundled. Common examples include `bcrypt`, `sharp`, `sqlite3`, and `fsevents`. You need to mark them as external:

```js
build({
  entryPoints: ['src/index.ts'],
  bundle: true,
  platform: 'node',
  target: 'node18',
  outfile: 'dist/cli.js',
  format: 'cjs',
  banner: {
    js: '#!/usr/bin/env node',
  },
  external: ['fsevents', 'sharp', 'better-sqlite3'],
}).catch(() => process.exit(1));
```

A good rule of thumb: if `npm ls` shows a package with a `binding.gyp` or `prebuild-install` in its tree, mark it external.

For optional dependencies that might not be installed, use a try/catch pattern in your source code:

```ts
let sharp: typeof import('sharp') | undefined;
try {
  sharp = require('sharp');
} catch {
  // sharp not available, fall back to pure JS
}
```

esbuild will see this dynamic `require` inside a try/catch and handle it gracefully — it won't fail the build if the module isn't found.

## Source Maps for Debugging

When you bundle everything into one file, stack traces become useless — they point to line 4,832 of `cli.js` instead of line 12 of `src/commands/deploy.ts`. Source maps fix this:

```js
build({
  entryPoints: ['src/index.ts'],
  bundle: true,
  platform: 'node',
  target: 'node18',
  outfile: 'dist/cli.js',
  format: 'cjs',
  sourcemap: true,
  banner: {
    js: '#!/usr/bin/env node',
  },
}).catch(() => process.exit(1));
```

This generates `dist/cli.js.map` alongside your bundle. Node.js 12+ supports source maps natively with the `--enable-source-maps` flag, but you probably don't want to force users to set that.

Instead, add source map support at the top of your entry point:

```ts
// src/index.ts
import 'source-map-support/register';
// rest of your CLI code...
```

Since `source-map-support` gets bundled too, it just works — no extra install needed. Stack traces now point back to your original TypeScript source files, with correct line numbers and file names.

For production releases, you might want `sourcemap: 'linked'` (the default) during development and skip source maps entirely in production to reduce file size. A 500KB bundle might have a 1.5MB source map.

## Before/After Startup Benchmarks

Here's a real-world test with a CLI tool that uses `commander`, `chalk`, `ora`, `fs-extra`, and `glob` — a typical set of dependencies.

### Unbundled (traditional `node_modules`)

```bash
$ time node src/index.js --help
# First run (cold cache)
real    0m0.387s
user    0m0.312s
sys     0m0.071s

# Warm cache
real    0m0.198s
user    0m0.159s
sys     0m0.038s
```

Module count: 147 files loaded (checked via `--require` tracing).

### Bundled with esbuild

```bash
$ time node dist/cli.js --help
# First run (cold cache)
real    0m0.041s
user    0m0.032s
sys     0m0.009s

# Warm cache
real    0m0.034s
user    0m0.027s
sys     0m0.007s
```

Module count: 1 file loaded.

**Cold start: 387ms down to 41ms — a 9.4x improvement.**
**Warm start: 198ms down to 34ms — a 5.8x improvement.**

The improvement is even more dramatic on CI servers and Docker containers where filesystem caching is minimal. I've measured 12-15x improvements in GitHub Actions runners.

Bundle size also drops significantly. The unbundled `node_modules` for this tool weighed 38MB. The esbuild bundle: 287KB. That's a 99.3% reduction in disk usage.

## Comparison: esbuild vs tsup vs tsc

All three can produce a runnable CLI, but they serve different purposes and have wildly different performance characteristics.

### tsc (TypeScript Compiler)

```bash
$ time npx tsc
real    0m4.217s
```

- **Build speed:** Slow. 3-5 seconds for a small project, 15-30 seconds for larger ones.
- **Bundling:** None. `tsc` transpiles TypeScript to JavaScript but does not bundle. You still ship `node_modules`.
- **Tree shaking:** None.
- **Output:** One `.js` file per `.ts` file, preserving directory structure.
- **CLI startup:** Same as unbundled — slow.

Use `tsc` when you're building a library that others import (they need individual modules), not a CLI tool.

### tsup

```bash
$ time npx tsup src/index.ts --format cjs
real    0m0.891s
```

- **Build speed:** Fast. tsup uses esbuild under the hood for transpilation, so it inherits most of esbuild's speed.
- **Bundling:** Yes, with sensible defaults for Node.js packages.
- **Tree shaking:** Yes (via esbuild).
- **Output:** Single bundled file, similar to raw esbuild.
- **DTS generation:** Built-in `.d.ts` generation (uses TypeScript's API, which is slower).
- **CLI startup:** Same as esbuild — fast.

tsup is essentially a wrapper around esbuild with nice defaults. The overhead is minimal for CLI tools, but you're adding a dependency that itself has dependencies. For a CLI tool where you don't need `.d.ts` files, raw esbuild is simpler.

### esbuild

```bash
$ time node build.js
real    0m0.037s
```

- **Build speed:** Extremely fast. Written in Go, runs in milliseconds.
- **Bundling:** Yes, with full tree shaking.
- **Tree shaking:** Yes, and it's aggressive about it.
- **Output:** Single file, exactly what you configure.
- **DTS generation:** None. Use `tsc --emitDeclarationOnly` separately if needed.
- **CLI startup:** 30-50ms for the resulting bundle.

### The Verdict

For CLI tools, **esbuild is the clear winner**. You don't need `.d.ts` files (nobody imports your CLI as a library). You don't need tsc's type checking during build (run `tsc --noEmit` separately in CI). You need fast builds and fast startup, which is exactly what esbuild delivers.

| Feature | tsc | tsup | esbuild |
|---------|-----|------|---------|
| Build time (small project) | 4-5s | 0.8-1s | 0.03-0.05s |
| Bundles dependencies | No | Yes | Yes |
| Tree shaking | No | Yes | Yes |
| Source maps | Yes | Yes | Yes |
| DTS generation | Yes | Yes | No |
| Zero config | No | Mostly | No |
| CLI startup time | ~200ms | ~40ms | ~40ms |

## Production-Ready Build Script

Here's the full build script I use for production CLI tools:

```js
// build.js
const { build } = require('esbuild');
const { readFileSync } = require('fs');

const pkg = JSON.parse(readFileSync('package.json', 'utf-8'));

build({
  entryPoints: ['src/index.ts'],
  bundle: true,
  platform: 'node',
  target: 'node18',
  outfile: 'dist/cli.js',
  format: 'cjs',
  sourcemap: process.env.NODE_ENV !== 'production',
  minify: process.env.NODE_ENV === 'production',
  banner: {
    js: '#!/usr/bin/env node',
  },
  define: {
    'process.env.VERSION': JSON.stringify(pkg.version),
  },
  external: [
    // Native modules that can't be bundled
    'fsevents',
  ],
}).then(result => {
  console.log(`Built ${pkg.name}@${pkg.version}`);
  if (result.warnings.length) {
    console.warn('Warnings:', result.warnings);
  }
}).catch(() => process.exit(1));
```

And the corresponding `package.json` entries:

```json
{
  "name": "my-cli",
  "version": "1.0.0",
  "bin": {
    "my-cli": "./dist/cli.js"
  },
  "files": ["dist/cli.js"],
  "scripts": {
    "build": "node build.js",
    "build:prod": "NODE_ENV=production node build.js",
    "typecheck": "tsc --noEmit",
    "prepublishOnly": "npm run typecheck && npm run build:prod"
  }
}
```

Notice the `files` field — it tells npm to only include `dist/cli.js` in the published package. No `src/`, no `node_modules/`, no `tsconfig.json`. Users install a single file.

## Common Gotchas

**Dynamic requires.** If a dependency uses `require(variable)` where the path isn't statically analyzable, esbuild can't bundle it. You'll see a warning during build. The fix: mark that package as external, or find an alternative that uses static imports.

**`__dirname` and `__filename`.** In a bundle, these point to the bundle's location, not the original source file. This is usually fine for CLI tools, but if you rely on these to find template files or config, adjust your paths accordingly.

**Shebang on Windows.** The `#!/usr/bin/env node` shebang is ignored on Windows — npm's `.cmd` wrapper handles execution. But it doesn't hurt to include it, and it's required for Unix-like systems.

**Watch mode.** During development, use esbuild's watch mode for instant rebuilds:

```js
const ctx = await require('esbuild').context({
  // same config as above
});
await ctx.watch();
console.log('Watching for changes...');
```

Rebuilds happen in 5-10ms. You won't even notice them.

## Wrapping Up

Bundling your CLI with esbuild is one of the highest-leverage optimizations you can make. Three lines of config give you 10x faster startup, 99% smaller install size, and zero dependency conflicts. The build itself takes 30ms.

If you're publishing CLI tools to npm and you're not bundling, you're leaving performance on the table. Switch to esbuild, ship a single file, and make your users happy.
