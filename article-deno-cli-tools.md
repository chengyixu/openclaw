# Deno 2 for CLI Tools: Should You Switch from Node.js?

The CLI tool ecosystem has long been Node.js territory. From `create-react-app` to `eslint` to `npm` itself, JavaScript-based command-line tools run on Node. But Deno 2 arrived with a bold promise: full backwards compatibility with npm packages while keeping everything that made Deno appealing in the first place — built-in TypeScript, a permission system, and `deno compile` for single-binary distribution.

After building over 40 CLI tools on Node.js and experimenting with porting several to Deno 2, I have a grounded perspective on when the switch makes sense and when it doesn't. This article walks through every dimension that matters for CLI tool authors: developer experience, distribution, security, performance, and the practical migration path.

## The State of Deno 2

Deno 2 is not the Deno you might remember from 2020. The original release was opinionated to the point of isolation — no `node_modules`, no `package.json`, no npm compatibility. That philosophical purity earned respect but limited adoption. Deno 2 changed course dramatically.

The key shifts:

- **Full npm compatibility.** You can `import chalk from "npm:chalk"` and it works. `node_modules` is supported. `package.json` is recognized.
- **Node.js built-in modules.** `import fs from "node:fs"` works out of the box.
- **LSP and tooling maturity.** The VS Code extension, formatter, and linter are production-ready.
- **Stable APIs.** The `Deno` namespace APIs hit stability for file I/O, networking, and subprocess management.

This means you no longer have to choose between Deno's ergonomics and the npm ecosystem. You get both. For CLI tool authors, this changes the calculus entirely.

## Built-in TypeScript: No Build Step, No tsconfig

Here is the single biggest quality-of-life improvement for CLI tools. In Node.js, shipping a TypeScript CLI requires a build pipeline:

```
# Typical Node.js TypeScript CLI setup
npm init -y
npm install typescript @types/node ts-node
npx tsc --init
# Configure tsconfig.json
# Write source in src/
# Compile to dist/
# Point package.json "bin" to dist/cli.js
```

That is six steps before you write a single line of application code. In Deno:

```typescript
// cli.ts — this is the entire setup
const name = Deno.args[0] ?? "world";
console.log(`Hello, ${name}!`);
```

```bash
deno run cli.ts
```

There is no `tsconfig.json` because Deno's TypeScript configuration is sensible by default (strict mode enabled, modern target). There is no compilation step because Deno runs TypeScript natively. There is no `ts-node` or `tsx` because the runtime handles it directly.

For CLI tools, this matters more than it does for web applications. CLI tools are often small, focused utilities. The ratio of build configuration to actual code is painfully high in Node.js. Deno eliminates that overhead entirely.

You can still customize TypeScript behavior with a `deno.json` file if needed, but the defaults are good enough for the vast majority of CLI tools.

## The Permission System: Security That Actually Matters for CLIs

Node.js runs with full system access by default. Your CLI tool can read any file, make any network request, and execute any subprocess. Deno flips this: by default, a script can do nothing. You grant permissions explicitly:

```bash
# Read-only file access to current directory
deno run --allow-read=. cli.ts

# Network access to specific domains
deno run --allow-net=api.github.com cli.ts

# Full permissions (equivalent to Node.js)
deno run -A cli.ts
```

For CLI tool users, this is genuinely valuable. When you install a random npm package globally and run it, you are trusting that tool with everything on your machine. Deno's permission system lets users run third-party CLI tools with confidence:

```bash
# I trust this tool to read files but not touch the network
deno run --allow-read my-linter.ts

# I trust this tool to make API calls but not read my filesystem
deno run --allow-net my-api-client.ts
```

The permission flags available for CLI tools:

| Flag | What It Controls |
|------|-----------------|
| `--allow-read` | Filesystem read access |
| `--allow-write` | Filesystem write access |
| `--allow-net` | Network access |
| `--allow-env` | Environment variable access |
| `--allow-run` | Subprocess execution |
| `--allow-ffi` | Foreign function interface |
| `--allow-sys` | System information access |

You can scope most of these to specific paths, domains, or commands. A CLI tool that processes local Markdown files needs `--allow-read=.` and `--allow-write=.` — nothing else. If it suddenly tries to phone home to a tracking server, Deno blocks it.

In practice, many developers just use `-A` (allow all) for their own tools. But for distribution, the permission model is a genuine security advantage over Node.js. You can document the minimum permissions your tool needs, and users can verify that the tool stays within those boundaries.

## deno compile: The Distribution Game-Changer

This is where Deno pulls decisively ahead for CLI tools. The `deno compile` command produces a single standalone binary:

```bash
deno compile --allow-read --allow-write cli.ts
# Produces: cli (or cli.exe on Windows)
```

That binary includes the Deno runtime, your TypeScript code, and all dependencies. Users do not need Deno, Node.js, or anything else installed. They download one file and run it.

Compare this to Node.js CLI distribution:

1. **npm global install:** Requires Node.js. Version conflicts. Permission issues. Works, but adds friction.
2. **npx:** Downloads on every run. Slow. Requires Node.js.
3. **pkg/nexe:** Third-party bundlers that produce binaries. They work, but they are unofficial, sometimes buggy, and add another build step.
4. **Docker:** Overkill for a CLI tool.

`deno compile` is a first-party, well-maintained solution. Cross-compilation is supported:

```bash
# Compile for Linux from macOS
deno compile --target x86_64-unknown-linux-gnu cli.ts

# Compile for Windows from macOS
deno compile --target x86_64-pc-windows-msvc cli.ts

# Compile for ARM Linux (Raspberry Pi, etc.)
deno compile --target aarch64-unknown-linux-gnu cli.ts
```

The resulting binaries are larger than you might expect — typically 60-100 MB because they embed the full Deno runtime. This is the main drawback. A comparable Go binary would be 10-15 MB. But for many distribution scenarios, a 80 MB self-contained binary beats asking users to install a specific Node.js version.

You can also embed permissions into the compiled binary:

```bash
deno compile --allow-read=. --allow-write=. --allow-net=api.github.com cli.ts
```

The compiled binary will only ever have those permissions, regardless of how the user runs it. This is a distribution feature that has no Node.js equivalent.

## The Standard Library: Fewer Dependencies, Fewer Problems

Node.js CLI tools typically start with a dependency installation:

```bash
npm install commander chalk ora inquirer glob fs-extra
```

That is six dependencies (with dozens of transitive dependencies) for basic CLI functionality: argument parsing, colored output, spinners, prompts, file globbing, and filesystem utilities.

Deno's standard library and built-in APIs cover most of this:

```typescript
// Argument parsing — built into the standard library
import { parseArgs } from "jsr:@std/cli/parse-args";

// Colored output — built into the standard library
import { bold, red, green } from "jsr:@std/fmt/colors";

// File system operations — built into Deno namespace
const content = await Deno.readTextFile("input.txt");
await Deno.writeTextFile("output.txt", result);

// Path manipulation — built into the standard library
import { join, resolve, basename } from "jsr:@std/path";

// File globbing — built into the standard library
import { expandGlob } from "jsr:@std/fs/expand-glob";
```

The standard library is hosted on JSR (JavaScript Registry) and versioned. It is maintained by the Deno core team and receives regular updates. The quality is high, the APIs are consistent, and the documentation is thorough.

For CLI tools specifically, fewer dependencies means:

- **Faster installation.** No `node_modules` explosion.
- **Smaller attack surface.** Fewer packages to audit.
- **Less maintenance.** Fewer Dependabot PRs.
- **More predictable behavior.** Standard library APIs are stable and well-tested.

You can still use npm packages when the standard library does not cover your needs. The `npm:` specifier makes this seamless:

```typescript
import inquirer from "npm:inquirer";  // For complex interactive prompts
import ora from "npm:ora";            // For spinners (if @std/cli doesn't suffice)
```

## Built-in Testing: deno test

Every CLI tool needs tests. In Node.js, you choose between Jest, Vitest, Mocha, AVA, tap, and others. Each has its own configuration, its own assertion style, and its own quirks.

Deno has one test runner. It is built in. It requires no configuration:

```typescript
// cli_test.ts
import { assertEquals } from "jsr:@std/assert";
import { parseCommand } from "./cli.ts";

Deno.test("parseCommand handles basic input", () => {
  const result = parseCommand(["--name", "test"]);
  assertEquals(result.name, "test");
});

Deno.test("parseCommand uses defaults", () => {
  const result = parseCommand([]);
  assertEquals(result.name, "world");
});

Deno.test({
  name: "file processing reads correctly",
  permissions: { read: true },
  async fn() {
    const content = await Deno.readTextFile("test-fixtures/sample.txt");
    assertEquals(content.trim(), "expected content");
  },
});
```

```bash
deno test
```

Notice the third test: you can scope permissions per test. This lets you verify that your CLI tool works correctly with minimal permissions, catching accidental permission escalation during development.

The test runner supports:

- **Filtering:** `deno test --filter "parseCommand"` runs matching tests.
- **Watch mode:** `deno test --watch` reruns on file changes.
- **Coverage:** `deno test --coverage` generates coverage reports.
- **Parallel execution:** Tests run in parallel by default.
- **Sanitizers:** Built-in checks for leaked resources (open files, dangling timers).

The resource sanitizer is particularly valuable for CLI tools. If your tool opens a file handle and forgets to close it, the test runner catches it. In Node.js, this kind of resource leak silently passes tests and causes problems in production.

## Publishing: deno.land/x, JSR, npm — or All Three

Deno 2 gives you multiple publishing options:

### JSR (JavaScript Registry)

JSR is the modern registry built by the Deno team. It supports TypeScript natively, generates documentation automatically, and works with both Deno and Node.js:

```bash
deno publish
```

Your `deno.json` defines the package:

```json
{
  "name": "@yourscope/cli-tool",
  "version": "1.0.0",
  "exports": "./cli.ts"
}
```

JSR packages are available to Node.js users via `npx jsr add @yourscope/cli-tool`.

### npm

You can still publish to npm. Use `dnt` (Deno to Node Transform) to build a Node.js-compatible package from your Deno source:

```typescript
// build_npm.ts
import { build } from "jsr:@deno/dnt";

await build({
  entryPoints: ["./cli.ts"],
  outDir: "./npm",
  shims: { deno: true },
  package: {
    name: "my-cli-tool",
    version: "1.0.0",
    bin: { "my-cli": "./esm/cli.js" }
  },
});
```

```bash
deno run -A build_npm.ts
cd npm && npm publish
```

### Both

The optimal strategy for maximum reach: publish to JSR for Deno users, publish to npm for Node.js users, and offer `deno compile` binaries for users who want zero-dependency installation. This triples your distribution surface without tripling your maintenance burden — you maintain one TypeScript codebase.

## Performance: Startup Time and I/O

CLI tools live and die by startup time. A linter that takes 500ms to start feels sluggish. Users notice.

### Startup Time

Deno's cold startup is slower than Node.js. On a typical machine:

- **Node.js:** ~30-40ms for a minimal script
- **Deno:** ~50-70ms for a minimal script
- **deno compile binary:** ~40-50ms

The difference is small in absolute terms but noticeable for tools that run on every keystroke or file save (formatters, linters in watch mode). For tools that run once and do significant work (code generators, build tools, API clients), the startup difference is irrelevant.

### I/O Performance

For file-heavy CLI tools, Deno's async I/O performance is comparable to Node.js. Both use libuv (Deno via Tokio on the Rust side, but the patterns are similar). In benchmarks processing thousands of files:

- **Sequential file reads:** Deno and Node.js are within 5% of each other.
- **Concurrent file processing:** Deno's `Promise.all` patterns perform similarly to Node.js equivalents.
- **Network I/O:** Deno's `fetch` (built-in, Web API-compatible) is marginally faster than `node-fetch` and comparable to Node.js's built-in `fetch`.

### Where Deno Wins on Performance

`deno compile` binaries skip the module resolution and TypeScript compilation steps entirely. For complex CLI tools with many source files, the compiled binary can start noticeably faster than the interpreted version.

Deno also benefits from V8 snapshots in compiled binaries, which can pre-initialize your application state. This is an advanced optimization but available when you need it.

## Migration Path: Node.js CLI to Deno

If you have an existing Node.js CLI tool, here is the practical migration path:

### Step 1: Audit Your Dependencies

Check which npm packages you actually need. Many Node.js CLI dependencies have Deno standard library equivalents:

| npm Package | Deno Equivalent |
|-------------|----------------|
| `commander` / `yargs` | `@std/cli/parse-args` |
| `chalk` | `@std/fmt/colors` |
| `glob` | `@std/fs/expand-glob` |
| `fs-extra` | `Deno.readTextFile`, `Deno.writeTextFile`, `@std/fs` |
| `path` | `@std/path` |
| `dotenv` | `@std/dotenv` |
| `assert` | `@std/assert` |

For packages without Deno equivalents, use the `npm:` specifier. They will work without changes.

### Step 2: Update Imports

```typescript
// Before (Node.js)
const fs = require("fs");
const path = require("path");
const chalk = require("chalk");

// After (Deno)
import { bold, red } from "jsr:@std/fmt/colors";
import { join } from "jsr:@std/path";
// fs operations use Deno namespace directly
```

### Step 3: Replace Node.js APIs

The biggest changes involve `process` and `fs`:

```typescript
// Before
const args = process.argv.slice(2);
const content = fs.readFileSync("file.txt", "utf-8");
process.exit(1);

// After
const args = Deno.args;
const content = await Deno.readTextFile("file.txt");
Deno.exit(1);
```

### Step 4: Update the Entry Point

Node.js CLI tools use a shebang and `package.json` bin field. Deno CLI tools use `deno.json` tasks or direct execution:

```json
{
  "tasks": {
    "start": "deno run --allow-read --allow-write cli.ts",
    "compile": "deno compile --allow-read --allow-write --output my-tool cli.ts"
  }
}
```

### Step 5: Test with deno test

Port your Jest/Vitest tests. The assertion API is similar enough that most tests need only import changes.

A typical Node.js CLI with 5-10 dependencies and 500-1000 lines of code takes about 2-4 hours to migrate fully, including tests. The effort scales linearly with codebase size but sublinearly with dependency count (since many npm packages work unchanged via `npm:` imports).

## Building a Complete CLI Tool in Deno

Let us build a practical example: a CLI tool that scans a directory for TODO comments and generates a report.

```typescript
#!/usr/bin/env -S deno run --allow-read

import { parseArgs } from "jsr:@std/cli/parse-args";
import { bold, yellow, green, dim } from "jsr:@std/fmt/colors";
import { expandGlob } from "jsr:@std/fs/expand-glob";
import { relative } from "jsr:@std/path";

interface Todo {
  file: string;
  line: number;
  text: string;
  priority: "HIGH" | "MEDIUM" | "LOW";
}

function getPriority(text: string): Todo["priority"] {
  if (text.includes("FIXME") || text.includes("URGENT")) return "HIGH";
  if (text.includes("HACK") || text.includes("XXX")) return "MEDIUM";
  return "LOW";
}

async function findTodos(dir: string, glob: string): Promise<Todo[]> {
  const todos: Todo[] = [];
  const pattern = `${dir}/${glob}`;

  for await (const entry of expandGlob(pattern, { globstar: true })) {
    if (!entry.isFile) continue;

    try {
      const content = await Deno.readTextFile(entry.path);
      const lines = content.split("\n");

      for (let i = 0; i < lines.length; i++) {
        const match = lines[i].match(/\/\/\s*(TODO|FIXME|HACK|XXX|URGENT)[\s:]*(.+)/i);
        if (match) {
          todos.push({
            file: relative(dir, entry.path),
            line: i + 1,
            text: match[2].trim(),
            priority: getPriority(match[0]),
          });
        }
      }
    } catch {
      // Skip files that cannot be read as text
    }
  }

  return todos;
}

function formatReport(todos: Todo[]): string {
  if (todos.length === 0) return green("No TODOs found.");

  const grouped = Object.groupBy(todos, (t) => t.priority);
  const lines: string[] = [bold(`Found ${todos.length} TODOs:\n`)];

  for (const priority of ["HIGH", "MEDIUM", "LOW"] as const) {
    const items = grouped[priority];
    if (!items?.length) continue;

    const color = priority === "HIGH" ? yellow : dim;
    lines.push(bold(`  ${priority} (${items.length}):`));
    for (const todo of items) {
      lines.push(color(`    ${todo.file}:${todo.line} — ${todo.text}`));
    }
    lines.push("");
  }

  return lines.join("\n");
}

// Main
const args = parseArgs(Deno.args, {
  string: ["dir", "glob"],
  boolean: ["json", "help"],
  default: { dir: ".", glob: "**/*.{ts,js,tsx,jsx}" },
});

if (args.help) {
  console.log(`
${bold("todo-scan")} — Find TODO comments in your codebase

${bold("Usage:")}
  todo-scan [options]

${bold("Options:")}
  --dir <path>    Directory to scan (default: .)
  --glob <pattern> File pattern (default: **/*.{ts,js,tsx,jsx})
  --json          Output as JSON
  --help          Show this help
`);
  Deno.exit(0);
}

const todos = await findTodos(args.dir, args.glob);

if (args.json) {
  console.log(JSON.stringify(todos, null, 2));
} else {
  console.log(formatReport(todos));
}

Deno.exit(todos.some((t) => t.priority === "HIGH") ? 1 : 0);
```

This tool demonstrates several Deno advantages:

- **No build step.** The shebang line makes it directly executable: `chmod +x todo-scan.ts && ./todo-scan.ts`
- **Minimal permissions.** It only needs `--allow-read`. No network, no subprocess, no environment access.
- **Zero npm dependencies.** Everything comes from the Deno standard library.
- **Compile to binary.** `deno compile --allow-read --output todo-scan todo-scan.ts` produces a standalone executable.
- **Built-in testing.** Write tests in `todo-scan_test.ts` and run `deno test`.

The equivalent Node.js version would need `commander`, `chalk`, `glob`, and a TypeScript build pipeline. That is not a massive burden, but it is friction that Deno eliminates.

## When Deno Makes Sense

**Choose Deno when:**

- You are starting a new CLI tool from scratch.
- You want single-binary distribution without third-party bundlers.
- Security matters — you want to advertise minimal permissions.
- You want TypeScript without a build step.
- Your tool has few or no npm dependencies.
- You are building internal tools where you control the runtime environment.

**Stick with Node.js when:**

- Your tool heavily depends on npm packages that use native addons (N-API modules). While Deno supports many, compatibility is not 100%.
- Your team has deep Node.js expertise and no appetite for learning a new runtime.
- You need the npm ecosystem's distribution reach and your users are exclusively Node.js developers.
- Your existing tool is large, well-tested, and working. Migration cost exceeds benefit.
- You depend on Node.js-specific frameworks (e.g., oclif for complex multi-command CLIs).

**Consider both when:**

- You want maximum reach. Write in Deno, publish to JSR and npm via `dnt`.
- You want compiled binaries AND npm distribution.
- Your tool is simple enough that maintaining dual publishing is low-effort.

## The Verdict

Deno 2 is the better runtime for new CLI tools. The combination of built-in TypeScript, `deno compile`, the permission system, and the standard library eliminates an entire category of tooling friction that Node.js CLI authors deal with daily.

But "better for new tools" does not mean "migrate everything." If you have working Node.js CLI tools with established user bases, the migration cost is real and the user-facing benefits are modest. Your users care about what the tool does, not what runtime it uses.

The practical approach: build your next CLI tool in Deno. Keep your existing Node.js tools on Node.js. Use `dnt` to publish to both registries if you want maximum reach. And take advantage of `deno compile` for distribution — it is genuinely the best option available for shipping self-contained JavaScript CLI tools today.

The runtime wars are less interesting than the code you ship. Deno 2 removes enough friction to be worth your attention. Whether it is worth your migration effort depends entirely on your specific situation.
