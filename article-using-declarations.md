# Using Declarations: Automatic Resource Cleanup in JavaScript

The TC39 Explicit Resource Management proposal (currently at Stage 3) introduces `using` declarations to JavaScript — a language-level mechanism for deterministic, automatic cleanup of resources. If you have ever forgotten to close a file handle, release a database connection, or remove a temporary directory, this proposal exists to make that entire category of bugs structurally impossible.

## The Problem: Manual Cleanup Is Fragile

Consider a typical Node.js CLI tool that opens a database connection, does some work, and cleans up:

```js
const db = openDatabase();
try {
  await migrate(db);
} finally {
  db.close();
}
```

This works, but it scales poorly. Add a file handle, a temp directory, and a network socket, and your `finally` block becomes a tower of cleanup logic — each piece manually wired and easy to forget. Nest two or three of these and you are staring at the "pyramid of doom" all over again.

The `using` declaration solves this by tying cleanup to scope exit, automatically.

## How `using` Works

A `using` declaration is syntactically similar to `const`. When the enclosing block scope exits — whether normally or via an exception — the runtime calls the object's `[Symbol.dispose]()` method:

```js
function processFile(path) {
  using handle = openFile(path);
  // work with handle...
} // handle[Symbol.dispose]() is called here automatically
```

No `try/finally`. No manual `.close()`. The cleanup is guaranteed by the language.

For asynchronous resources, `await using` pairs with `Symbol.asyncDispose`:

```js
async function query() {
  await using connection = await pool.getConnection();
  const rows = await connection.execute("SELECT * FROM users");
  return rows;
} // connection[Symbol.asyncDispose]() is awaited here
```

## Symbol.dispose and Symbol.asyncDispose

To make any object work with `using`, implement one of two well-known symbols:

```js
class TempDirectory {
  #path;

  constructor(prefix) {
    this.#path = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  }

  get path() {
    return this.#path;
  }

  [Symbol.dispose]() {
    fs.rmSync(this.#path, { recursive: true, force: true });
  }
}
```

Now any function can create a temporary directory that cleans itself up:

```js
function buildArtifact() {
  using tmp = new TempDirectory("build-");
  // write files into tmp.path, run compilers, etc.
} // directory is deleted here, no matter what
```

The async counterpart is identical in shape:

```js
class DatabaseConnection {
  #conn;

  constructor(conn) {
    this.#conn = conn;
  }

  async query(sql, params) {
    return this.#conn.execute(sql, params);
  }

  async [Symbol.asyncDispose]() {
    await this.#conn.end();
  }
}
```

The contract is simple: `Symbol.dispose` for synchronous cleanup, `Symbol.asyncDispose` for asynchronous. If an object implements both, `using` calls the synchronous one and `await using` calls the asynchronous one.

## DisposableStack: Composing Multiple Resources

Real applications rarely manage a single resource. `DisposableStack` (and its async counterpart `AsyncDisposableStack`) lets you aggregate multiple disposables into one unit:

```js
function setupTestEnvironment() {
  using stack = new DisposableStack();

  const tmpDir = stack.use(new TempDirectory("test-"));
  const db = stack.use(openDatabase(tmpDir.path + "/test.db"));
  const server = stack.adopt(startServer(db), (s) => s.shutdown());

  return { tmpDir, db, server, [Symbol.dispose]() { stack.dispose(); } };
}
```

Key methods on `DisposableStack`:

- **`use(disposable)`** — adds a disposable and returns it. Calls `[Symbol.dispose]()` on stack disposal.
- **`adopt(value, onDispose)`** — adds a non-disposable value with a custom cleanup callback. Perfect for third-party objects you do not control.
- **`defer(callback)`** — registers an arbitrary cleanup function, like Go's `defer`.
- **`move()`** — transfers ownership of all registered resources to a new stack, leaving the original empty. Useful when a factory function wants to hand off cleanup responsibility to the caller.

Resources are disposed in reverse order of registration (LIFO), matching the natural dependency order.

## CLI Use Cases

This feature is particularly powerful in CLI tools, where processes are short-lived and resource leaks can leave behind orphaned files, zombie processes, or locked database rows.

### File Handles

```js
async function convertImage(inputPath, outputPath) {
  await using input = await openFileHandle(inputPath, "r");
  await using output = await openFileHandle(outputPath, "w");
  await transcode(input, output);
} // both handles closed, even if transcode throws
```

### Database Connections with Transactions

```js
async function runMigration(pool) {
  await using conn = await pool.getConnection();
  await conn.beginTransaction();

  using rollbackGuard = {
    committed: false,
    [Symbol.dispose]() {
      if (!this.committed) conn.rollback();
    },
  };

  await conn.execute(migrationSQL);
  await conn.commit();
  rollbackGuard.committed = true;
} // if commit was never reached, the transaction rolls back
```

### Temporary Directories in Build Tools

```js
async function packageRelease(version) {
  using buildDir = new TempDirectory("release-");
  using stack = new DisposableStack();

  const lockfile = stack.adopt(
    acquireFileLock(".release.lock"),
    (lock) => lock.release()
  );

  await compile({ outDir: buildDir.path });
  await createTarball(buildDir.path, `release-${version}.tar.gz`);
} // lock released, temp dir deleted — guaranteed
```

## Current Status and Adoption

The proposal is at Stage 3 in TC39, meaning the specification is complete and implementations are underway. TypeScript has supported `using` and `await using` since version 5.2. Node.js has experimental support behind the `--harmony-using` flag in recent versions. Babel and esbuild have transform plugins available.

For library authors, the path forward is clear: implement `Symbol.dispose` on any object that holds a resource. File handles, streams, database connections, mutex locks, event listener subscriptions, child processes — anything with a "close," "release," or "destroy" method is a candidate.

## Why This Matters

`using` declarations do not introduce new capability. Everything they do was already possible with `try/finally`. What they introduce is *structural correctness* — the cleanup is co-located with the acquisition, enforced by syntax, and impossible to forget. The same shift happened in C++ with RAII, in C# with `using` statements, and in Python with `with` blocks. JavaScript is finally getting its version, and it is worth adopting the moment your runtime supports it.
