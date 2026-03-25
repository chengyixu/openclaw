# cosmiconfig: The Standard for CLI Tool Configuration Discovery

If you've ever built a CLI tool or library in Node.js, you know the configuration problem: users want to configure your tool, but *where* should they put their config? In `package.json`? A `.toolrc` file? A `tool.config.js` file? YAML? TOML?

The answer, for most of the Node.js ecosystem, is **cosmiconfig** — a tiny, battle-tested library that searches for configuration files in all the places users expect. It powers the config discovery behind tools like Prettier, ESLint, Stylelint, semantic-release, lint-staged, and hundreds more.

In this article, we'll cover everything you need to know to integrate cosmiconfig into your own CLI tools and libraries — from basic setup to custom loaders and TypeScript integration.

---

## What cosmiconfig Does

cosmiconfig solves a simple but tedious problem: finding a user's configuration file regardless of where they put it. When you call cosmiconfig with your tool's name (say, `"mytool"`), it searches the following locations in order:

1. A `mytool` property in `package.json`
2. A `.mytoolrc` file (JSON or YAML)
3. A `.mytoolrc.json` file
4. A `.mytoolrc.yaml` or `.mytoolrc.yml` file
5. A `.mytoolrc.js`, `.mytoolrc.ts`, `.mytoolrc.mjs`, or `.mytoolrc.cjs` file
6. A `mytool.config.js`, `mytool.config.ts`, `mytool.config.mjs`, or `mytool.config.cjs` file

It walks up the directory tree from the current working directory until it finds one of these, or hits the home directory. The first match wins.

This is exactly the behavior users expect. They've been trained by Prettier (`.prettierrc`), ESLint (`.eslintrc`), Babel (`.babelrc`), and dozens of other tools that all use cosmiconfig under the hood.

---

## Setup in 5 Lines of Code

Getting started is remarkably simple. Install cosmiconfig:

```bash
npm install cosmiconfig
```

Then use it:

```typescript
import { cosmiconfig } from 'cosmiconfig';

const explorer = cosmiconfig('mytool');
const result = await explorer.search();
console.log(result?.config); // The parsed configuration object
```

That's it. Four lines (five counting the import) and your tool now supports every common configuration format and location.

The `search()` method returns either a result object or `null` if no configuration was found. The result object contains:

```typescript
{
  config: { /* the parsed config */ },
  filepath: '/path/to/.mytoolrc.json',
  isEmpty: false
}
```

You can also load a specific file directly if the user passes a `--config` flag:

```typescript
const result = await explorer.load('/path/to/custom-config.json');
```

---

## Supported File Formats

Out of the box, cosmiconfig handles:

- **JSON** — `.mytoolrc.json` or extensionless `.mytoolrc` with JSON content
- **YAML** — `.mytoolrc.yaml`, `.mytoolrc.yml`, or extensionless `.mytoolrc` with YAML content
- **JavaScript (CommonJS)** — `.mytoolrc.cjs`, `mytool.config.cjs`
- **JavaScript (ESM)** — `.mytoolrc.js`, `.mytoolrc.mjs`, `mytool.config.js`, `mytool.config.mjs`
- **TypeScript** — `.mytoolrc.ts`, `mytool.config.ts` (requires a custom loader or cosmiconfig-typescript-loader)
- **package.json** — a `"mytool"` key inside the project's `package.json`

The extensionless `.mytoolrc` file is parsed first as JSON, then as YAML if JSON parsing fails. This matches the convention established by tools like Babel and ESLint years ago.

For JavaScript and TypeScript files, cosmiconfig expects a default export:

```javascript
// mytool.config.js
export default {
  verbose: true,
  output: './dist',
  plugins: ['plugin-a', 'plugin-b']
};
```

---

## Custom Loaders for YAML, TOML, and Beyond

cosmiconfig's loader system is extensible. A loader is simply a function that takes a file path and its content, and returns a parsed configuration object.

Here's how to add TOML support:

```typescript
import { cosmiconfig } from 'cosmiconfig';
import { parse as parseToml } from '@iarna/toml';

const explorer = cosmiconfig('mytool', {
  loaders: {
    '.toml': (filepath, content) => {
      return parseToml(content);
    }
  },
  searchPlaces: [
    'package.json',
    '.mytoolrc',
    '.mytoolrc.json',
    '.mytoolrc.yaml',
    '.mytoolrc.yml',
    '.mytoolrc.toml',         // Add TOML to search
    'mytool.config.js',
    'mytool.config.ts',
  ]
});
```

Note that when you add a custom loader, you also need to add the corresponding file to `searchPlaces` so cosmiconfig knows to look for it.

You can override built-in loaders too. For example, if you want stricter JSON parsing:

```typescript
const explorer = cosmiconfig('mytool', {
  loaders: {
    '.json': (filepath, content) => {
      try {
        return JSON.parse(content);
      } catch (err) {
        throw new Error(`Invalid JSON in ${filepath}: ${err.message}`);
      }
    }
  }
});
```

Custom loaders can also be asynchronous — just return a Promise:

```typescript
const explorer = cosmiconfig('mytool', {
  loaders: {
    '.toml': async (filepath, content) => {
      const { parse } = await import('@iarna/toml');
      return parse(content);
    }
  }
});
```

---

## Caching for Performance

cosmiconfig caches results by default. Once it finds a configuration file, subsequent calls to `search()` or `load()` return the cached result without hitting the filesystem again.

This matters when your tool is called multiple times during a build process, in a watch mode, or when integrated into an editor plugin that checks config on every keystroke.

```typescript
const explorer = cosmiconfig('mytool');

// First call: hits the filesystem
const result1 = await explorer.search();

// Second call: returns cached result instantly
const result2 = await explorer.search();

// Clear the cache when needed (e.g., file watcher detects a change)
explorer.clearCaches();

// Next call hits the filesystem again
const result3 = await explorer.search();
```

There are two caches internally: a **search cache** (keyed by directory) and a **load cache** (keyed by file path). The `clearCaches()` method clears both. You can also clear them individually with `clearSearchCache()` and `clearLoadCache()`.

If you want to disable caching entirely (useful in tests), pass `cache: false`:

```typescript
const explorer = cosmiconfig('mytool', { cache: false });
```

---

## TypeScript Integration

cosmiconfig itself ships with full TypeScript type definitions. The result type is generic, so you can type your configuration:

```typescript
import { cosmiconfig, CosmiconfigResult } from 'cosmiconfig';

interface MyToolConfig {
  verbose: boolean;
  output: string;
  plugins: string[];
  maxRetries?: number;
}

const explorer = cosmiconfig('mytool');
const result = await explorer.search();

if (result && !result.isEmpty) {
  const config = result.config as MyToolConfig;
  console.log(config.verbose);  // boolean
  console.log(config.output);   // string
}
```

To support `.ts` config files from your users (like `mytool.config.ts`), you need the `cosmiconfig-typescript-loader` package:

```bash
npm install cosmiconfig-typescript-loader
```

```typescript
import { cosmiconfig } from 'cosmiconfig';
import { TypeScriptLoader } from 'cosmiconfig-typescript-loader';

const explorer = cosmiconfig('mytool', {
  loaders: {
    '.ts': TypeScriptLoader(),
  }
});
```

This lets users write strongly-typed configuration files:

```typescript
// mytool.config.ts
import type { MyToolConfig } from 'mytool';

const config: MyToolConfig = {
  verbose: true,
  output: './dist',
  plugins: ['plugin-a'],
};

export default config;
```

This is the pattern used by Vitest (`vitest.config.ts`), Vite (`vite.config.ts`), and other modern tools.

---

## Real Example: Adding Config Discovery to a CLI Tool

Let's build a practical example — a CLI tool called `quickbuild` that compiles and bundles files. We'll integrate cosmiconfig so users can configure it however they prefer.

```typescript
#!/usr/bin/env node
// src/cli.ts

import { cosmiconfig } from 'cosmiconfig';
import { TypeScriptLoader } from 'cosmiconfig-typescript-loader';
import { Command } from 'commander';

// Define the config shape
interface QuickBuildConfig {
  entry: string;
  outDir: string;
  minify: boolean;
  sourcemap: boolean;
  target: 'es2020' | 'es2022' | 'esnext';
  plugins: string[];
}

// Defaults
const defaults: QuickBuildConfig = {
  entry: './src/index.ts',
  outDir: './dist',
  minify: false,
  sourcemap: true,
  target: 'es2022',
  plugins: [],
};

async function loadConfig(configPath?: string): Promise<QuickBuildConfig> {
  const explorer = cosmiconfig('quickbuild', {
    searchPlaces: [
      'package.json',
      '.quickbuildrc',
      '.quickbuildrc.json',
      '.quickbuildrc.yaml',
      '.quickbuildrc.yml',
      '.quickbuildrc.js',
      '.quickbuildrc.cjs',
      '.quickbuildrc.mjs',
      '.quickbuildrc.ts',
      'quickbuild.config.js',
      'quickbuild.config.cjs',
      'quickbuild.config.mjs',
      'quickbuild.config.ts',
    ],
    loaders: {
      '.ts': TypeScriptLoader(),
    },
  });

  const result = configPath
    ? await explorer.load(configPath)
    : await explorer.search();

  if (!result || result.isEmpty) {
    console.log('No config found, using defaults.');
    return defaults;
  }

  console.log(`Config loaded from: ${result.filepath}`);
  return { ...defaults, ...result.config };
}

// CLI setup
const program = new Command();

program
  .name('quickbuild')
  .option('-c, --config <path>', 'Path to config file')
  .option('--minify', 'Minify output')
  .option('--no-sourcemap', 'Disable sourcemaps')
  .action(async (options) => {
    // Load config from file
    const config = await loadConfig(options.config);

    // CLI flags override file config
    if (options.minify) config.minify = true;
    if (options.sourcemap === false) config.sourcemap = false;

    console.log('Building with config:', config);
    // ... run the actual build
  });

program.parse();
```

Now users can configure `quickbuild` any way they like:

**Option A — package.json:**
```json
{
  "quickbuild": {
    "entry": "./src/main.ts",
    "minify": true
  }
}
```

**Option B — .quickbuildrc.yml:**
```yaml
entry: ./src/main.ts
outDir: ./build
minify: true
target: esnext
```

**Option C — quickbuild.config.ts:**
```typescript
export default {
  entry: './src/main.ts',
  outDir: './build',
  minify: true,
  target: 'esnext' as const,
  plugins: ['compress', 'analyze'],
};
```

All three work out of the box. The user picks their preferred format, cosmiconfig finds it, and your tool merges it with sensible defaults.

---

## Key Takeaways

cosmiconfig removes the entire configuration-discovery problem from your plate. Instead of writing file-searching logic, format parsers, and directory-walking code, you get it all in a single function call.

The library is tiny (no heavy dependencies), fast (built-in caching), and proven (used by tools processing millions of files daily). It supports JSON, YAML, JS, and TS out of the box, and its loader system extends to any format you need.

If you're building a CLI tool or library that accepts configuration, cosmiconfig is the standard. Use it, and your users will find their config files exactly where they expect them — because every other tool they use already works the same way.
