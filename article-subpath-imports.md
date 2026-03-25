# Package.json Imports: Subpath Imports for Cleaner CLI Code

If you've ever written `import { logger } from '../../../../utils/logger.js'` in a CLI tool and felt your soul leave your body, subpath imports are the fix you didn't know existed. Built directly into Node.js since v12.19, the `imports` field in `package.json` replaces the tangled mess of relative paths with clean, deterministic aliases — no bundler plugins, no `tsconfig.json` hacks, no third-party resolvers.

## The Problem: Relative Path Hell

Every non-trivial CLI project eventually develops the same disease. Your entry point imports a utility three directories up. That utility imports a config loader two directories sideways. A refactor moves one file, and suddenly half your import statements are broken.

```js
// The nightmare
import { parseArgs } from '../../../core/args.js';
import { loadConfig } from '../../config/loader.js';
import { formatOutput } from '../../../ui/format.js';
import { createLogger } from '../../../../shared/logger.js';
```

Developers have tried everything: `tsconfig.json` paths, Webpack aliases, symlinks, `NODE_PATH` hacks. Each solution works in one context and breaks in another. TypeScript paths don't affect runtime resolution. Webpack aliases don't work outside the bundle. `NODE_PATH` is fragile and non-portable.

Subpath imports solve this at the platform level.

## How Subpath Imports Work

Add an `imports` field to your `package.json`. Every key must start with `#` — this is what distinguishes internal imports from package names.

```json
{
  "name": "my-cli",
  "type": "module",
  "imports": {
    "#core/*": "./src/core/*.js",
    "#ui/*": "./src/ui/*.js",
    "#config": "./src/config/loader.js",
    "#logger": "./src/shared/logger.js"
  }
}
```

Now your imports become:

```js
import { parseArgs } from '#core/args';
import { loadConfig } from '#config';
import { formatOutput } from '#ui/format';
import { createLogger } from '#logger';
```

No matter where in the project tree you write this, it resolves the same way. Move a file from `src/commands/deploy/` to `src/commands/` — zero import changes needed.

The `#` prefix is mandatory by spec. Node.js uses it to unambiguously separate subpath imports from npm package names, which means there's never a collision between `#utils` (your internal module) and `utils` (a hypothetical npm package).

## Conditional Imports: The Real Power

The `imports` field supports conditions — the same mechanism behind the `exports` field's conditional mapping. This is where subpath imports go from "nice alias" to "essential tool."

```json
{
  "imports": {
    "#db": {
      "production": "./src/db/postgres.js",
      "development": "./src/db/sqlite.js",
      "default": "./src/db/sqlite.js"
    },
    "#logger": {
      "node": "./src/logger/node.js",
      "default": "./src/logger/browser.js"
    }
  }
}
```

Your application code stays identical regardless of environment:

```js
import { connect } from '#db';
import { log } from '#logger';
```

Node.js resolves the correct file based on active conditions. You control conditions via the `--conditions` flag (`node --conditions=production server.js`) or through the `resolve.conditions` option in programmatic use. Custom conditions like `production` and `development` give you environment-specific wiring without `if/else` blocks scattered across your codebase.

The built-in conditions Node.js recognizes include `node`, `import` (for ESM), `require` (for CJS), and `default` (the fallback). You can combine them:

```json
{
  "imports": {
    "#stream": {
      "node": {
        "import": "./src/stream/node-esm.js",
        "require": "./src/stream/node-cjs.cjs"
      },
      "default": "./src/stream/web.js"
    }
  }
}
```

This is how you ship a CLI tool that works across ESM and CJS without wrapper files or dual-package hazards.

## TypeScript Path Mapping Alignment

TypeScript doesn't natively resolve `#imports` from `package.json` in older versions. Starting with TypeScript 5.4+, setting `moduleResolution` to `"bundler"` or `"nodenext"` enables automatic resolution of the `imports` field. For earlier versions, you need to mirror the mappings in `tsconfig.json`:

```json
{
  "compilerOptions": {
    "module": "nodenext",
    "moduleResolution": "nodenext",
    "paths": {
      "#core/*": ["./src/core/*"],
      "#ui/*": ["./src/ui/*"],
      "#config": ["./src/config/loader"],
      "#logger": ["./src/shared/logger"]
    }
  }
}
```

With `moduleResolution: "nodenext"`, TypeScript reads the `imports` field directly from `package.json`, and the `paths` entries become redundant. This is the recommended setup for new projects. The TypeScript compiler will follow the exact same resolution algorithm that Node.js uses at runtime, eliminating the classic "it compiles but crashes at runtime" problem.

If you're using `tsup`, `esbuild`, or `unbuild` to compile your CLI, these bundlers also respect the `imports` field when resolving modules during the build step, so your aliases work end-to-end.

## The Node.js Resolution Algorithm

When Node.js encounters an import specifier starting with `#`, it follows a specific resolution path defined in the ECMAScript Module spec:

1. **Find the closest `package.json`** — Node.js walks up the directory tree from the importing file until it finds a `package.json` with an `imports` field.

2. **Match the specifier** — The runtime checks if the import specifier (e.g., `#core/args`) matches any key in `imports`. Pattern keys using `*` are matched with the wildcard portion captured for substitution.

3. **Evaluate conditions** — If the matched value is a conditions object (not a string), Node.js evaluates conditions in order. The first matching condition wins. This is a top-down, first-match algorithm — order matters.

4. **Resolve the target** — The final string value is resolved relative to the `package.json` location, producing an absolute file path.

5. **Enforce encapsulation** — Subpath imports can only map to files within the package. Attempting to map `#foo` to `../outside/file.js` throws an `ERR_INVALID_PACKAGE_CONFIG` error. This is a security and correctness feature — your internal aliases can't accidentally escape the package boundary.

This resolution is synchronous and cached. There's zero runtime performance cost after the first resolution of each specifier.

## Practical Patterns for CLI Tools

**Pattern 1: Platform-specific adapters.** CLI tools that run on both macOS and Windows often need platform-specific code for things like keychain access or file watching. Map `#platform` conditionally and keep your command handlers platform-agnostic.

**Pattern 2: Test doubles.** Map `#db` to a real database client in production and an in-memory mock during testing. Run tests with `node --conditions=test` and your test harness automatically gets the mock — no dependency injection framework needed.

**Pattern 3: Feature flags.** Use custom conditions as compile-time feature flags. `node --conditions=experimental` can activate experimental command handlers mapped through `#commands/*` without touching the main code path.

**Pattern 4: Monorepo internal packages.** In a monorepo, each workspace package can define its own `#imports`. Since resolution starts from the nearest `package.json`, there's no cross-contamination between workspace packages.

## Migration Checklist

Adopting subpath imports in an existing CLI project takes about fifteen minutes:

1. Add the `imports` field to `package.json` with mappings for your most-used directories.
2. Update `tsconfig.json` to use `moduleResolution: "nodenext"` (or add matching `paths` for older setups).
3. Find-and-replace relative imports in your source files. Start with the deepest directories — they have the ugliest paths.
4. Run your test suite. If a specifier doesn't resolve, you'll get a clear `ERR_PACKAGE_IMPORT_NOT_DEFINED` error pointing to the exact missing mapping.
5. Remove any `NODE_PATH` hacks, custom resolvers, or bundler alias plugins you were using before.

Subpath imports are stable, spec-compliant, and supported everywhere Node.js runs. They're not a build tool feature that might change next year — they're part of the module resolution algorithm itself. For CLI tools especially, where you control the runtime and don't need browser compatibility layers, there's no reason to keep navigating relative path hell.
