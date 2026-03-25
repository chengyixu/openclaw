# fs-extra: The Missing File System Methods for CLI Tools

Node.js ships with a powerful `fs` module, but anyone who has built a CLI tool knows the pain: recursive directory creation requires flags, copying directories means writing recursive logic, and reading JSON demands parsing boilerplate. The `fs-extra` package fills every gap. It drops in as a replacement for `fs`, adds the methods you actually need, and has been downloaded over 200 million times per month for good reason.

This article walks through the core `fs-extra` methods, compares them with native `fs/promises`, and explains when to reach for each.

## Installation and Setup

```bash
npm install fs-extra
```

`fs-extra` re-exports everything from the native `fs` module, so you can replace your import entirely:

```js
// Before
const fs = require('fs');
const fse = require('fs-extra');

// After — fs-extra includes all native methods
const fs = require('fs-extra');
```

Every method supports both callbacks and promises. The examples below use `async/await` with the promise API.

## The Core Methods

### copy

Copying a single file with native `fs` is straightforward. Copying an entire directory is not. `fs.cp` was added in Node 16.7 with a `recursive` option, but `fs-extra` has provided this for years with more predictable behavior.

```js
const fs = require('fs-extra');

// Copy a file
await fs.copy('src/config.json', 'dist/config.json');

// Copy an entire directory
await fs.copy('templates/', 'output/project/');

// Overwrite existing files (default is true)
await fs.copy('src/', 'dist/', { overwrite: false, errorOnExist: true });

// Filter which files get copied
await fs.copy('src/', 'dist/', {
  filter: (src) => !src.includes('node_modules'),
});
```

The `filter` option is particularly useful in CLI tools that scaffold projects. You can exclude `.git` directories, lock files, or anything else that should not travel with a template.

**Native equivalent:** `fs.promises.cp(src, dest, { recursive: true })` works in Node 16.7+, but lacks the `filter` callback's async support and has had edge-case bugs in early releases.

### move

Renaming files across devices fails with `fs.rename`. The operation is not a simple inode update when source and destination live on different partitions. `fs-extra` handles this transparently by falling back to copy-then-remove.

```js
await fs.move('downloads/archive.tar.gz', '/mnt/backup/archive.tar.gz');

// Overwrite if destination exists
await fs.move('tmp/output.csv', 'data/output.csv', { overwrite: true });
```

**Native equivalent:** `fs.promises.rename` works only on the same filesystem. Cross-device moves require manual copy and unlink.

### mkdirp (ensureDir)

Creating nested directories was painful before Node 10.12 added `recursive: true` to `fs.mkdir`. `fs-extra` provides `ensureDir` (aliased as `mkdirp` and `mkdirs`) which does the same thing but predates the native option by years.

```js
await fs.ensureDir('output/reports/2024/q3');

// Same thing, different name
await fs.mkdirp('output/reports/2024/q3');
```

If the directory already exists, it silently succeeds. No `EEXIST` errors to catch.

**Native equivalent:** `fs.promises.mkdir(path, { recursive: true })` is now fully equivalent. If your minimum Node version is 10.12+, the native option works fine here.

### remove

Deleting a directory and all its contents required `fs.rmdir` with `recursive: true` (deprecated) or `fs.rm` with `recursive: true` (Node 14.14+). `fs-extra` provides `remove`, which handles files and directories uniformly.

```js
// Remove a directory and everything inside it
await fs.remove('dist/');

// Remove a single file
await fs.remove('tmp/cache.json');

// No error if it doesn't exist
await fs.remove('nonexistent/path');
```

The silent no-op on missing paths is invaluable in CLI tools. Clean commands should not fail because the build directory was already deleted.

**Native equivalent:** `fs.promises.rm(path, { recursive: true, force: true })` in Node 14.14+ matches this behavior exactly.

### pathExists

A simple boolean check for whether a path exists. Native `fs` deprecated `fs.exists` years ago, pushing developers toward `fs.access` with a try-catch, which is verbose for a yes/no question.

```js
if (await fs.pathExists('config.yml')) {
  // load config
}
```

**Native equivalent:**
```js
try {
  await fs.promises.access('config.yml');
  // exists
} catch {
  // does not exist
}
```

`pathExists` saves three lines and a try-catch. In CLI tools that check for config files, lock files, or previous build output, this adds up.

### readJson and writeJson

These two methods eliminate the parse/stringify boilerplate that clutters every CLI tool dealing with JSON configuration.

```js
// Read and parse JSON
const pkg = await fs.readJson('package.json');
console.log(pkg.version);

// Write an object as formatted JSON
await fs.writeJson('config.json', { port: 3000, debug: true }, { spaces: 2 });
```

The `spaces` option controls indentation. Without it, the output is minified. `readJson` also accepts a `throws` option: set it to `false` to return `null` instead of throwing on invalid JSON.

**Native equivalent:**
```js
const pkg = JSON.parse(await fs.promises.readFile('package.json', 'utf8'));
await fs.promises.writeFile('config.json', JSON.stringify(obj, null, 2));
```

Not terrible, but `readJson`/`writeJson` are cleaner, especially when you use them dozens of times across a codebase.

### outputFile

`fs.writeFile` fails if the parent directory does not exist. `outputFile` creates the directory tree automatically before writing.

```js
// Parent directories are created if missing
await fs.outputFile('dist/assets/css/main.css', cssContent);
```

There is also `outputJson`, which combines `outputFile` with JSON serialization:

```js
await fs.outputJson('dist/manifest.json', manifest, { spaces: 2 });
```

**Native equivalent:** You need `mkdir` with `recursive: true` followed by `writeFile`. Two calls, two awaits, and an import of `path.dirname`:

```js
await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
await fs.promises.writeFile(filePath, content);
```

`outputFile` collapses this into a single call.

## When to Use fs-extra vs Native fs/promises

Native `fs/promises` has closed many of the gaps that originally made `fs-extra` essential. Here is a practical decision framework:

| Method | fs-extra | Native equivalent | Verdict |
|---|---|---|---|
| `copy` (directories) | `copy` with filter | `cp` (Node 16.7+) | fs-extra for filter support |
| `move` (cross-device) | `move` | Manual copy + unlink | fs-extra wins |
| `mkdirp` | `ensureDir` | `mkdir({ recursive: true })` | Native is fine |
| `remove` | `remove` | `rm({ recursive: true, force: true })` | Native is fine (14.14+) |
| `pathExists` | `pathExists` | `access` + try/catch | fs-extra for readability |
| `readJson` / `writeJson` | Built-in | Parse/stringify manually | fs-extra for convenience |
| `outputFile` | Built-in | `mkdir` + `writeFile` | fs-extra for convenience |

**Use native `fs/promises` when:** your project targets Node 16+ and you only need `mkdir`, `rm`, and basic file operations. Fewer dependencies means smaller attack surface and simpler audits.

**Use `fs-extra` when:** you are building CLI tools that copy directories with filters, move files across devices, or work heavily with JSON config files. The convenience methods save real code and eliminate entire categories of edge-case bugs.

## A Practical Example

Here is a CLI tool scaffolder that uses five `fs-extra` methods in under 20 lines:

```js
const fs = require('fs-extra');

async function scaffold(templateDir, targetDir) {
  if (await fs.pathExists(targetDir)) {
    await fs.remove(targetDir);
  }

  await fs.copy(templateDir, targetDir, {
    filter: (src) => !src.includes('.git'),
  });

  const pkg = await fs.readJson(`${targetDir}/package.json`);
  pkg.name = targetDir.split('/').pop();
  pkg.version = '0.1.0';

  await fs.outputJson(`${targetDir}/package.json`, pkg, { spaces: 2 });
}
```

Try doing that with native `fs` alone. It would be twice the code with twice the error handling.

## Conclusion

`fs-extra` is not a heavy framework. It is a thin, well-tested layer over Node's file system module that eliminates boilerplate. For CLI tools -- where file operations are the core workflow -- it remains the pragmatic choice. Use native methods where they have caught up, and reach for `fs-extra` where they have not. Your CLI code will be shorter, clearer, and more resilient for it.
