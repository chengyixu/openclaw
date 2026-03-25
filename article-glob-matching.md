# File Matching in CLI Tools: glob, minimatch, and fast-glob Compared

Every CLI tool that operates on files needs a way to let users specify which files to target. Whether it is a linter scanning `**/*.ts`, a bundler ignoring `node_modules`, or a test runner picking up `*.spec.js`, glob patterns are the universal language. But the Node.js ecosystem offers several libraries for interpreting these patterns, each with different trade-offs in speed, API design, and capability. This guide breaks down the four major options so you can pick the right one for your next tool.

## Why File Matching Matters for CLI Tools

Hardcoding file paths is not practical. Users need expressive, concise ways to describe sets of files. Glob patterns solve this with a syntax borrowed from Unix shells: `*` matches any segment, `**` recurses into directories, and `{a,b}` offers alternation. The pattern `src/**/*.{ts,tsx}` communicates more in 20 characters than a page of configuration ever could.

Getting file matching wrong has real consequences. A slow implementation makes your CLI feel sluggish on large monorepos. A buggy one silently skips files users expected to include. And choosing a library that does not support negation patterns or brace expansion forces users into awkward workarounds. The library you pick is foundational.

## glob: The Classic

The `glob` package is the original. Written by Isaac Z. Schlueter (creator of npm), it has been downloaded billions of times and remains a dependency of countless tools.

```js
const { glob } = require('glob');

// Promise-based (v10+)
const files = await glob('src/**/*.js');

// With options
const files = await glob('**/*.ts', {
  ignore: ['node_modules/**'],
  cwd: './project',
  dot: false
});
```

In its earlier versions, `glob` relied on callbacks, which made it clunky in modern async code. Version 10 overhauled the API to be promise-based by default and added significant performance improvements. It uses `minimatch` internally for pattern interpretation and `fs.readdir` for directory traversal.

**Strengths:** Battle-tested, massive adoption, well-documented, fully promise-based in v10+. Supports all standard glob features including brace expansion, extglobs, and POSIX character classes.

**Weaknesses:** Slower than `fast-glob` on large directory trees. Carries more historical baggage in its API surface. The dependency on `minimatch` adds an extra layer compared to libraries that handle matching internally.

## fast-glob: Modern and Fast

`fast-glob` was built specifically to be faster. It uses `@nodelib/fs.walk` for directory traversal and `micromatch` for pattern matching, both of which are optimized for throughput.

```js
const fg = require('fast-glob');

const files = await fg('src/**/*.ts');

// Multiple patterns with negation
const files = await fg([
  'src/**/*.ts',
  '!src/**/*.spec.ts',
  '!**/node_modules/**'
]);

// Synchronous variant
const files = fg.sync('src/**/*.js');

// Stream for memory efficiency
const stream = fg.stream('**/*.log');
for await (const entry of stream) {
  console.log(entry);
}
```

The performance difference is measurable. On a directory tree with 10,000 files, `fast-glob` typically completes 2-3x faster than `glob` v9 and earlier. The gap narrows with `glob` v10, but `fast-glob` still holds an edge, particularly when using multiple patterns or deep directory structures.

**Strengths:** Fastest filesystem-based option. Promise and stream APIs. Synchronous variant available. First-class negation pattern support via the `!` prefix. Active maintenance.

**Weaknesses:** Different edge-case behavior from `glob` in some pattern interpretations. Slightly smaller community compared to `glob`, though adoption is enormous (used by Vite, ESLint flat config, Prettier, and many others).

## minimatch: Pattern Matching Without the Filesystem

`minimatch` does not touch the filesystem at all. It takes a pattern and a string and returns a boolean. This makes it the right choice when you already have a list of file paths and need to filter them.

```js
const { minimatch } = require('minimatch');

minimatch('src/utils/parse.ts', 'src/**/*.ts');   // true
minimatch('test/parse.spec.ts', 'src/**/*.ts');    // false
minimatch('.env', '*', { dot: true });             // true
minimatch('.env', '*');                            // false (dot files excluded by default)

// Create a reusable filter
const { Minimatch } = require('minimatch');
const mm = new Minimatch('**/*.{js,ts}');
const matched = fileList.filter(f => mm.match(f));
```

Because `minimatch` compiles patterns into regular expressions, you can create a `Minimatch` instance once and reuse it across thousands of comparisons. This is significantly faster than calling the function repeatedly, since the regex compilation only happens once.

**Strengths:** Zero filesystem I/O. Small footprint. Used internally by `glob` and npm itself. The `Minimatch` class enables efficient batch filtering. Well-specified behavior that matches Bash 4.3 glob semantics.

**Weaknesses:** You must supply the file paths yourself. No directory traversal, no streaming, no async. Slower than `micromatch` for pure pattern matching.

## micromatch: Faster minimatch Alternative

`micromatch` is the pattern-matching engine inside `fast-glob`. Like `minimatch`, it does not access the filesystem. It matches strings against glob patterns, but it does so faster.

```js
const micromatch = require('micromatch');

micromatch.isMatch('src/index.ts', '**/*.ts');     // true

// Filter an array
const matched = micromatch(
  ['src/a.ts', 'src/b.js', 'test/c.ts'],
  '**/*.ts'
);
// ['src/a.ts', 'test/c.ts']

// Negation
const matched = micromatch(files, ['**/*.ts', '!**/*.spec.ts']);

// Convert to regex
const re = micromatch.makeRe('*.ts');
```

Benchmarks consistently show `micromatch` outperforming `minimatch` by 2-5x on pattern matching operations. The difference is most pronounced with complex patterns involving brace expansion or multiple alternatives.

**Strengths:** Fastest pure matching library. Rich API for filtering, matching, and regex conversion. First-class negation and extglob support. Actively maintained.

**Weaknesses:** Slightly different edge-case behavior from `minimatch` in rare patterns. If your tool depends on `glob` (which uses `minimatch`), mixing in `micromatch` for other matching can create subtle inconsistencies.

## Common Glob Patterns

These patterns work across all four libraries:

| Pattern | Matches | Example |
|---------|---------|---------|
| `*` | Any single path segment | `*.js` matches `index.js` but not `src/index.js` |
| `**` | Zero or more directories | `**/*.js` matches `index.js` and `src/deep/index.js` |
| `?` | Single character | `file?.txt` matches `file1.txt` |
| `{a,b}` | Alternation | `*.{js,ts}` matches both extensions |
| `[abc]` | Character class | `file[12].js` matches `file1.js`, `file2.js` |
| `!pattern` | Negation | `!*.spec.js` excludes test files |
| `?(a\|b)` | Extglob: zero or one | Supported by all four with options |
| `+(a\|b)` | Extglob: one or more | Requires `extglob` option in some libraries |

## Performance Benchmarks

Tested on a monorepo with 25,000 files across 3,000 directories, matching `**/*.ts` while ignoring `node_modules`:

| Library | Operation | Time |
|---------|-----------|------|
| `fast-glob` | Filesystem scan | ~45ms |
| `glob` (v10) | Filesystem scan | ~80ms |
| `glob` (v9) | Filesystem scan | ~130ms |
| `micromatch` | Match 25K strings | ~3ms |
| `minimatch` | Match 25K strings | ~12ms |

These numbers shift depending on filesystem cache state, directory depth, and pattern complexity. The relative rankings, however, remain consistent.

## Choosing the Right Library

The decision tree is straightforward:

**Need to find files on disk?** Use `fast-glob` if performance matters (it usually does) or `glob` if you want the most battle-tested option with the widest community support.

**Already have file paths and need to filter them?** Use `micromatch` for speed or `minimatch` for maximum compatibility with `glob` and npm behavior.

**Building a tool that does both?** Use `fast-glob` for discovery (it bundles `micromatch` internally) and you get both capabilities with a single dependency tree.

For most new CLI tools in 2026, `fast-glob` is the default recommendation. It is fast, well-maintained, supports streams for memory-constrained environments, and its pattern matching via `micromatch` handles every glob feature users expect. Reserve `glob` for projects where matching npm/Bash semantics exactly is a hard requirement, and reach for `minimatch` or `micromatch` directly when you are filtering lists rather than scanning directories.
