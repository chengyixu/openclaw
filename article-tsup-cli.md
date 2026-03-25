# tsup: The Fastest Way to Bundle TypeScript CLI Tools

If you build CLI tools in TypeScript, you already know the pain. You need to compile to JavaScript, handle CommonJS and ESM, generate type declarations, keep build times fast, and somehow not lose your mind configuring it all. Most bundlers make this harder than it should be.

**tsup** fixes that. It is a zero-config TypeScript bundler powered by esbuild under the hood, purpose-built for library and CLI authors. One command, and you get production-ready output with dual format support, type declarations, tree shaking, and sub-second builds.

This article breaks down exactly how to use tsup to bundle TypeScript CLI tools — and why it beats the alternatives.

---

## The Bundling Problem for CLI Tools

When you ship a CLI tool written in TypeScript, the build step needs to do several things:

1. **Compile TypeScript to JavaScript** — Node.js does not run `.ts` files natively (yet).
2. **Output CommonJS and/or ESM** — depending on who consumes your package.
3. **Generate `.d.ts` declaration files** — if your tool exposes a programmatic API alongside the CLI.
4. **Bundle dependencies** — or explicitly mark them as external.
5. **Add a shebang** — so `#!/usr/bin/env node` ends up at the top of your entry point.
6. **Stay fast** — nobody wants a 30-second build for a 500-line CLI.

With `tsc` alone, you handle compilation but not bundling. With raw `esbuild`, you get speed but have to wire up declarations and format switching yourself. With Rollup or Webpack, you get power but drown in configuration.

tsup sits in the sweet spot: fast, opinionated, and flexible enough to cover real-world CLI projects.

---

## tsup vs tsc vs esbuild: Which Should You Use?

### tsc (TypeScript Compiler)

The built-in compiler. It transpiles TypeScript and generates declaration files, but it does **not** bundle. Every source file produces a corresponding output file. For CLI tools, this means:

- You ship your entire `src/` directory structure as compiled JS.
- No tree shaking, no dead code elimination.
- Slow on large projects (type-checking is expensive).
- No minification.

**Verdict:** Fine for simple projects. Falls apart when you need a single bundled output or dual CJS/ESM.

### esbuild

Blazing fast. Written in Go. Compiles TypeScript and bundles in milliseconds. But:

- No `.d.ts` generation. At all.
- No built-in dual CJS/ESM output — you have to run it twice with different configs.
- No watch mode that handles both formats simultaneously.
- You end up writing a build script to orchestrate it.

**Verdict:** The engine is incredible, but you need a wrapper to use it for real CLI projects. That wrapper is tsup.

### tsup

Uses esbuild for compilation and bundling, then optionally runs a parallel TypeScript process for declaration files. You get:

- Sub-second builds (esbuild speed).
- Dual CJS/ESM output with one flag.
- `.d.ts` generation without sacrificing build speed.
- Watch mode, minification, external dependency handling — all built in.
- Zero config for standard projects.

**Verdict:** The right tool for TypeScript CLI projects. Period.

---

## Zero-Config Setup

Install tsup:

```bash
npm install tsup typescript --save-dev
```

Add a build script to `package.json`:

```json
{
  "scripts": {
    "build": "tsup"
  }
}
```

Create your entry point at `src/index.ts`. Run `npm run build`. Done.

By default, tsup will:

- Read `src/index.ts` as the entry point.
- Output bundled JavaScript to `dist/`.
- Use ESM format.
- Exclude `node_modules` from the bundle.

No config file needed. No `tsconfig.json` required (though tsup respects it if present). For a basic CLI tool, this is all you need.

---

## Dual CJS/ESM Output

The ecosystem is split. Some consumers expect CommonJS (`require()`), others expect ESM (`import`). Ship both:

```bash
tsup src/index.ts --format cjs,esm
```

This produces:

```
dist/
  index.js      # ESM
  index.cjs     # CommonJS
```

In your `package.json`, wire up both:

```json
{
  "main": "./dist/index.cjs",
  "module": "./dist/index.js",
  "exports": {
    ".": {
      "import": "./dist/index.js",
      "require": "./dist/index.cjs"
    }
  }
}
```

Now your package works everywhere — `require('your-tool')` and `import 'your-tool'` both resolve correctly.

---

## DTS Generation

If your CLI tool also exports functions for programmatic use, consumers need type declarations. Enable them:

```bash
tsup src/index.ts --format cjs,esm --dts
```

This generates `dist/index.d.ts` (and `dist/index.d.cts` for CJS) alongside the JavaScript output. Under the hood, tsup spawns a separate TypeScript process for declaration generation so it does not slow down the esbuild-powered compilation.

For more control, use `--dts-resolve` to inline type declarations from dependencies, or `--dts-only` to generate declarations without JavaScript output.

---

## Watch Mode

During development, rebuild on every file change:

```bash
tsup src/index.ts --watch
```

tsup uses chokidar for file watching, and because esbuild rebuilds in milliseconds, the feedback loop is nearly instant. Pair it with `nodemon` or a custom script to restart your CLI on rebuild:

```json
{
  "scripts": {
    "dev": "tsup src/index.ts --watch --onSuccess 'node dist/index.js'"
  }
}
```

The `--onSuccess` flag runs a command after every successful build. For CLI development, this means you edit, save, and immediately see the result.

---

## Minification

For published CLI tools, minification reduces install size:

```bash
tsup src/index.ts --minify
```

tsup delegates minification to esbuild, which is dramatically faster than Terser. For most CLI tools, minification shaves 30-60% off bundle size with zero runtime cost.

You can also use `--minify-whitespace`, `--minify-syntax`, or `--minify-identifiers` for granular control.

---

## External Dependencies Handling

By default, tsup marks everything in `dependencies` and `peerDependencies` as external — they will not be bundled into your output. This is the correct behavior for CLI tools published to npm, because:

- Users install dependencies via `npm install`, so they already exist in `node_modules`.
- Bundling them would duplicate code and inflate package size.
- Some packages (native modules, packages with side effects) break when bundled.

To explicitly bundle a dependency (useful for zero-dependency distributions):

```typescript
// tsup.config.ts
import { defineConfig } from 'tsup'

export default defineConfig({
  noExternal: ['chalk', 'ora'],
})
```

To explicitly externalize something that is not in your `package.json`:

```typescript
export default defineConfig({
  external: ['fsevents'],
})
```

---

## Complete tsup.config.ts for CLI Projects

Here is a production-ready configuration for a TypeScript CLI tool:

```typescript
import { defineConfig } from 'tsup'

export default defineConfig({
  // Entry point — your CLI's main file
  entry: ['src/index.ts'],

  // Output both formats for maximum compatibility
  format: ['cjs', 'esm'],

  // Generate type declarations in parallel
  dts: true,

  // Remove previous build output
  clean: true,

  // Minify for smaller install size
  minify: true,

  // Generate sourcemaps for debugging
  sourcemap: true,

  // Target Node.js 18+ (adjust to your minimum supported version)
  target: 'node18',

  // Split code for better tree shaking (ESM only)
  splitting: true,

  // Add shebang to CLI entry point
  banner: {
    js: '#!/usr/bin/env node',
  },

  // Keep dependencies external (default behavior, explicit for clarity)
  external: [],

  // Bundle specific dependencies if you want zero-dep distribution
  // noExternal: ['chalk'],

  // Environment variables to inline at build time
  define: {
    'process.env.NODE_ENV': '"production"',
  },

  // Run after successful build
  onSuccess: 'echo "Build complete"',
})
```

Wire it into `package.json`:

```json
{
  "name": "my-cli-tool",
  "version": "1.0.0",
  "bin": {
    "my-cli": "./dist/index.js"
  },
  "main": "./dist/index.cjs",
  "module": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": {
      "import": {
        "types": "./dist/index.d.ts",
        "default": "./dist/index.js"
      },
      "require": {
        "types": "./dist/index.d.cts",
        "default": "./dist/index.cjs"
      }
    }
  },
  "files": ["dist"],
  "scripts": {
    "build": "tsup",
    "dev": "tsup --watch --onSuccess 'node dist/index.js'",
    "prepublishOnly": "tsup"
  }
}
```

---

## Advanced Patterns

### Multiple Entry Points

If your CLI has subcommands in separate files:

```typescript
export default defineConfig({
  entry: {
    index: 'src/index.ts',
    migrate: 'src/commands/migrate.ts',
    generate: 'src/commands/generate.ts',
  },
  format: ['cjs', 'esm'],
  dts: true,
})
```

### Conditional Configuration

Different settings for development and production:

```typescript
export default defineConfig((options) => ({
  entry: ['src/index.ts'],
  format: ['cjs', 'esm'],
  dts: true,
  minify: !options.watch,
  sourcemap: !!options.watch,
  clean: !options.watch,
}))
```

When you run `tsup --watch`, `options.watch` is `true`, so minification is skipped and sourcemaps are enabled. In production builds, the opposite applies.

### Environment-Specific Builds

```typescript
export default defineConfig([
  {
    entry: ['src/index.ts'],
    format: ['esm'],
    dts: true,
    target: 'node18',
  },
  {
    entry: ['src/browser.ts'],
    format: ['esm', 'iife'],
    target: 'es2020',
    platform: 'browser',
  },
])
```

tsup accepts an array of configurations, building each one independently. This is useful if your package ships both a CLI and a browser SDK.

---

## Build Performance Comparison

On a typical 50-file TypeScript CLI project:

| Bundler    | Build Time | DTS Generation | Total   |
|------------|-----------|----------------|---------|
| tsc        | 4.2s      | included       | 4.2s    |
| esbuild    | 0.03s     | manual         | N/A     |
| Rollup     | 3.8s      | plugin needed  | 5.1s    |
| **tsup**   | **0.05s** | **parallel**   | **1.2s**|

tsup's total is higher than raw esbuild because declaration generation still invokes the TypeScript compiler. But the JavaScript bundling itself is essentially instant, and the DTS step runs in parallel so it does not block your workflow.

---

## When Not to Use tsup

tsup is not the right choice for:

- **Frontend applications** — use Vite or Next.js instead.
- **Monorepo-wide builds** — use Turborepo or Nx with tsup per package.
- **Projects that need Webpack plugins** — tsup uses esbuild, not Webpack.
- **Zero-TypeScript projects** — if you write plain JavaScript, esbuild alone is simpler.

For everything else — CLI tools, npm packages, Node.js libraries, serverless functions — tsup is the fastest path from TypeScript source to production bundle.

---

## Conclusion

tsup eliminates the build configuration tax for TypeScript CLI authors. Install it, point it at your entry file, and you get dual-format output, type declarations, minification, and sub-second builds. No Webpack config. No Rollup plugins. No build scripts.

If you are still running `tsc` and manually wiring up your CLI output, switch to tsup. Your build will be faster, your package.json will be cleaner, and you will never think about bundler configuration again.

```bash
npm install tsup --save-dev
npx tsup src/index.ts --format cjs,esm --dts --minify
```

That is the entire setup. Ship it.
