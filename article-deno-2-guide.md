# Deno 2.0: What JavaScript Developers Need to Know

For four years, Deno lived in a peculiar limbo: admired by developers who appreciated its security model and TypeScript-first design, but avoided in production because of the friction of leaving the Node.js ecosystem behind. Deno 2.0 changes that calculation entirely. With full Node.js API compatibility, first-class npm support, a built-in key-value store, a new package registry, and a production deployment platform, Deno 2 isn't asking you to abandon the JavaScript ecosystem — it's asking you to use it more safely. This guide covers everything you need to make an informed decision about Deno 2, whether you're evaluating it for new projects or planning a migration.

## What Actually Changed in Deno 2.0

Deno 1.x was a clean-room reimplementation of a JavaScript runtime with deliberate incompatibilities with Node.js — no `require()`, no `node_modules`, no `package.json`. The philosophy was sound, but the friction was real. Every time you needed a mature npm package, you hit a wall.

Deno 2.0 makes four architectural commitments that dissolve that friction:

1. **Full Node.js API compatibility** — `node:fs`, `node:path`, `node:http`, `node:crypto`, and the rest of the Node built-ins work natively.
2. **npm package support** — Import any npm package with `npm:` specifiers, no install step required.
3. **`package.json` support** — Deno reads and respects `package.json`, making existing projects portable.
4. **Workspace support** — Monorepos using npm/pnpm workspaces work out of the box.

The security model and TypeScript-first approach remain unchanged. What's new is that you no longer pay a compatibility tax to get them.

## Installing Deno 2

```bash
# macOS/Linux
curl -fsSL https://deno.land/install.sh | sh

# Windows (PowerShell)
irm https://deno.land/install.ps1 | iex

# Homebrew
brew install deno

# Verify
deno --version
# deno 2.x.x (release, ...)
```

Upgrade an existing installation:

```bash
deno upgrade
```

## Node.js Compatibility: Using Your Existing Code

The Node compatibility layer is the biggest practical change for developers considering Deno. Built-in Node modules are available via the `node:` prefix:

```ts
// This works in Deno 2
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const config = JSON.parse(readFileSync(join(__dirname, 'config.json'), 'utf-8'));
```

The `__filename` and `__dirname` workaround is needed because Deno uses ES modules (where these globals don't exist), just like Node.js in ESM mode. If this bothers you, use `import.meta.dirname` — it's now available in both Node 20+ and Deno 2.

### Running Existing Node.js Scripts

Many Node.js scripts run in Deno 2 with zero changes. Try it:

```bash
deno run --allow-read --allow-write my-existing-script.js
```

The `--allow-*` permission flags are still required — this is Deno's security model, and it's a feature. If a script you're auditing requests `--allow-net` when it should only need `--allow-read`, that's a signal worth investigating.

## npm Support: The Full Ecosystem, Securely

Import any npm package using the `npm:` specifier. No `npm install`, no `node_modules` (unless you want them):

```ts
import express from 'npm:express@4';
import { z } from 'npm:zod';
import chalk from 'npm:chalk';

const app = express();

app.get('/', (req, res) => {
  res.json({ message: 'Hello from Express on Deno!' });
});

app.listen(3000, () => {
  console.log(chalk.green('Server running on http://localhost:3000'));
});
```

Run it:

```bash
deno run --allow-net server.ts
```

Deno downloads and caches the npm package on first run. On subsequent runs, it uses the cache. No `package.json`, no lockfile management — unless you want those too.

### Using `package.json` in Deno

If you're migrating an existing project, Deno 2 reads your `package.json` and resolves bare specifiers from it:

```json
{
  "dependencies": {
    "express": "^4.18.2",
    "zod": "^3.22.4"
  }
}
```

```ts
// In a project with package.json, bare imports work
import express from 'express';
import { z } from 'zod';
```

Run `deno install` to populate a local `node_modules` directory when you need Node.js-compatible tooling that expects it. Otherwise, Deno uses its global cache.

## The JSR Registry: A Better npm

JSR (the JavaScript Registry, at jsr.io) is Deno's answer to npm's limitations. It's a registry designed for modern JavaScript:

- **TypeScript-native** — packages publish TypeScript source, not compiled JS. Documentation is auto-generated from types and JSDoc.
- **ESM-only** — no CommonJS compatibility shims.
- **Cross-runtime** — JSR packages run on Deno, Node.js, Bun, and browsers.
- **Automatic provenance** — every package version is linked to its source commit.

Import JSR packages with the `jsr:` specifier:

```ts
import { encodeBase64 } from 'jsr:@std/encoding/base64';
import { assertEquals } from 'jsr:@std/assert';

const encoded = encodeBase64(new TextEncoder().encode('Hello, JSR!'));
console.log(encoded); // SGVsbG8sIEpTUiE=
```

The `@std` scope contains Deno's standard library — stable, well-tested modules for common tasks like encoding, HTTP, path manipulation, testing, and more. These are the modules you reach for instead of `lodash` or `moment`.

### Publishing to JSR

```bash
deno publish
```

That's it. JSR reads your `deno.json`, validates your exports, and publishes. No build step, no transpilation, no `prepublish` script. Your TypeScript goes up as-is.

## Deno KV: A Built-in Distributed Store

Deno KV is a key-value store built directly into the runtime — no external database required for simple persistence needs. Locally, it uses SQLite. On Deno Deploy, it becomes a globally replicated store with strong consistency.

```ts
const kv = await Deno.openKv();

// Set a value
await kv.set(['users', 'alice'], {
  name: 'Alice',
  email: 'alice@example.com',
  createdAt: new Date().toISOString(),
});

// Get a value
const result = await kv.get<{ name: string; email: string }>(['users', 'alice']);
console.log(result.value); // { name: 'Alice', email: '...' }

// List with a prefix
for await (const entry of kv.list({ prefix: ['users'] })) {
  console.log(entry.key, entry.value);
}

// Delete
await kv.delete(['users', 'alice']);
```

Keys are arrays of strings, numbers, booleans, or `Uint8Array` values — the array structure makes hierarchical data natural without key string formatting.

### Atomic Transactions

KV supports atomic operations with optimistic concurrency control using `versionstamp`:

```ts
async function incrementCounter(kv: Deno.Kv, key: Deno.KvKey) {
  while (true) {
    const entry = await kv.get<number>(key);
    const currentValue = entry.value ?? 0;

    const result = await kv.atomic()
      .check(entry)  // only commit if versionstamp hasn't changed
      .set(key, currentValue + 1)
      .commit();

    if (result.ok) return currentValue + 1;
    // If check failed (concurrent write), retry
  }
}
```

This pattern is safe for counters, rate limiters, and any operation that needs "read-then-write" atomicity without distributed locks.

### KV for Session Storage

```ts
const kv = await Deno.openKv();

// Store a session (expires in 24 hours)
const SESSION_TTL = 1000 * 60 * 60 * 24;

await kv.set(
  ['sessions', sessionId],
  { userId, createdAt: Date.now() },
  { expireIn: SESSION_TTL }
);

// Retrieve
const session = await kv.get(['sessions', sessionId]);
if (!session.value) {
  throw new Error('Session expired or not found');
}
```

Built-in TTL expiry with `expireIn` — no cron jobs, no cleanup tasks.

## Deno Deploy: Edge Deployment in One Command

Deno Deploy is a globally distributed JavaScript runtime — your code runs at the edge, close to users, with zero cold starts. It's the natural deployment target for Deno applications.

```ts
// main.ts — a complete HTTP server
Deno.serve({ port: 8000 }, async (req) => {
  const url = new URL(req.url);

  if (url.pathname === '/api/hello') {
    return Response.json({ message: 'Hello from the edge!' });
  }

  if (url.pathname === '/api/time') {
    return Response.json({
      time: new Date().toISOString(),
      region: Deno.env.get('DENO_REGION') ?? 'unknown',
    });
  }

  return new Response('Not Found', { status: 404 });
});
```

Deploy with the Deno Deploy GitHub integration — push to main, it deploys automatically. Or use the CLI:

```bash
deployctl deploy --project=my-project main.ts
```

The `Deno.serve()` API accepts a `Request` and returns a `Response` — it's the same Fetch API interface you use in the browser and in Service Workers. No framework required for simple cases.

## Deno Configuration: `deno.json`

`deno.json` is the project configuration file — TypeScript config, import maps, task runner, and lint/format settings all in one place:

```json
{
  "name": "@myorg/myapp",
  "version": "1.0.0",
  "tasks": {
    "dev": "deno run --watch --allow-net --allow-read --allow-env src/main.ts",
    "test": "deno test --allow-read tests/",
    "lint": "deno lint",
    "fmt": "deno fmt"
  },
  "imports": {
    "@/": "./src/",
    "zod": "npm:zod@^3.22.4"
  },
  "lint": {
    "rules": {
      "include": ["no-unused-vars", "eqeqeq"]
    }
  },
  "fmt": {
    "useTabs": false,
    "lineWidth": 100,
    "indentWidth": 2,
    "singleQuote": true
  },
  "compilerOptions": {
    "strict": true,
    "lib": ["deno.window"]
  }
}
```

Run tasks with `deno task`:

```bash
deno task dev
deno task test
```

The `imports` field is an import map — it aliases module specifiers, letting you use short paths and centralize version management. Update a version in `deno.json` and it's updated everywhere.

## Migration Guide: Moving from Node.js to Deno

### Step 1: Audit your dependencies

Most popular npm packages work on Deno 2. The main exceptions are packages with native addons (`.node` files) — these won't work. Check deno.land/compatibility for known issues.

### Step 2: Add `node:` prefixes (or don't)

In Deno 2, bare `require('fs')` doesn't work, but `import { readFile } from 'node:fs/promises'` does. If your code already uses the `node:` prefix (as recommended in Node.js 18+), you're good. If not, do a find-and-replace:

```bash
# Simple sed replacement for common cases
sed -i "s/from 'fs'/from 'node:fs'/g" src/**/*.ts
sed -i "s/from 'path'/from 'node:path'/g" src/**/*.ts
```

### Step 3: Handle permission requirements

Add the appropriate `--allow-*` flags for your application's needs. In development, `--allow-all` is fine. For production and CI, be explicit:

```json
{
  "tasks": {
    "start": "deno run --allow-net=0.0.0.0:8000 --allow-read=./public --allow-env=DATABASE_URL,SECRET_KEY src/main.ts"
  }
}
```

Restricting network access to specific hosts/ports is powerful — a compromised dependency can't make arbitrary outbound connections.

### Step 4: Replace Node.js tooling

| Node.js | Deno 2 |
|---------|--------|
| `nodemon` | `deno run --watch` |
| `ts-node` / `tsx` | `deno run` (TypeScript built-in) |
| `eslint` + `prettier` | `deno lint` + `deno fmt` |
| `jest` / `vitest` | `deno test` |
| `dotenv` | `deno run --env-file=.env` |

The built-in TypeScript support alone eliminates a significant chunk of configuration overhead.

### Step 5: Migrate one service at a time

For large applications, migrate incrementally. Start with internal tools, scripts, or a single microservice. Deno's Node.js compatibility means you can share code between your Node.js and Deno services during the transition.

## Practical Takeaways

**Use `deno:` specifiers for new code, `npm:` for the ecosystem.** Write your application code with JSR packages (`jsr:@std/*`) — they're TypeScript-native and purpose-built. Reach for `npm:` for packages with no JSR equivalent.

**Lean into the permission model.** The friction of thinking about `--allow-net` and `--allow-read` upfront pays dividends in security audits. It forces you to articulate exactly what your code should be allowed to do.

**`deno task` is your Makefile replacement.** Stop writing `npm run` scripts or shell scripts. `deno.json` tasks are portable, TypeScript-aware, and run consistently across platforms.

**Deno KV is genuinely good for edge-native applications.** For Deno Deploy workloads that need simple persistence, KV eliminates the need to provision a separate database for many use cases.

**The migration cost is lower than you think.** The `node:` compatibility layer and `npm:` specifier support mean most Node.js code runs on Deno 2 with minimal changes. The bigger question is whether you want the security model and cleaner toolchain — for most new projects, the answer is yes.

Deno 2 isn't competing with Node.js so much as it's offering a better-tooled alternative that happens to be compatible with the world's largest package ecosystem. For new projects, it's worth serious evaluation. For existing projects, targeted migration of scripts and services can start delivering value immediately.
