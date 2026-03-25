# Bun Shell: Write Shell Scripts in JavaScript

Shell scripting is powerful but painful. Bash syntax is cryptic, error handling is an afterthought, and cross-platform compatibility is a nightmare. What if you could write shell scripts using JavaScript — with full access to template literals, async/await, and the entire npm ecosystem?

That is exactly what Bun Shell delivers. Introduced in Bun v1.0.24, the `Bun.$` API lets you write shell scripts using tagged template literals that execute as actual shell commands. No child processes, no string escaping headaches, no platform-specific gotchas. Just JavaScript that feels like bash.

## What Is Bun Shell?

Bun Shell is a cross-platform shell built directly into the Bun runtime. It exposes a `$` tagged template literal that parses and executes shell commands natively — without spawning `/bin/sh` or `cmd.exe` under the hood. This means the same script works on macOS, Linux, and Windows without modification.

```javascript
import { $ } from "bun";

await $`echo "Hello from Bun Shell"`;
```

That single line runs a shell command, streams its output to stdout, and throws an error if the command fails. No `child_process.exec`, no callback hell, no manual stream wiring.

## Tagged Template Literals: The Core API

The `$` function uses JavaScript tagged template literals, which means you can embed variables directly into commands with automatic escaping:

```javascript
import { $ } from "bun";

const filename = "my file with spaces.txt";
const content = "Hello, world!";

await $`echo ${content} > ${filename}`;
await $`cat ${filename}`;
```

Bun Shell automatically escapes interpolated values, preventing shell injection attacks. The variable `filename` containing spaces does not need manual quoting — Bun handles it. This is a massive security and ergonomics win over traditional approaches like `exec(`cat ${filename}`)` where a malicious filename could execute arbitrary commands.

## Capturing Output

By default, commands print to stdout. To capture output as a string, call `.text()`:

```javascript
const result = await $`ls -la`.text();
console.log(result);
```

You can also get output as raw bytes, a Blob, a JSON object, or line-by-line:

```javascript
// As a JSON object
const pkg = await $`cat package.json`.json();
console.log(pkg.name);

// As a ReadableStream for line-by-line processing
const stream = $`find . -name "*.ts"`.lines();
for await (const line of stream) {
  console.log(`Found: ${line}`);
}

// As an ArrayBuffer
const bytes = await $`cat image.png`.arrayBuffer();
```

## Piping: Compose Commands Naturally

Bun Shell supports Unix-style piping with the `|` operator, just like a real shell:

```javascript
const count = await $`find . -name "*.js" | wc -l`.text();
console.log(`JavaScript files: ${count.trim()}`);
```

You can also pipe programmatically by chaining `.pipe()` or feeding JavaScript data into commands:

```javascript
const input = "banana\napple\ncherry";
const sorted = await $`sort`.stdin(input).text();
console.log(sorted); // apple\nbanana\ncherry
```

This two-way interop between JavaScript values and shell commands is where Bun Shell truly shines.

## Globbing

Bun Shell supports glob patterns natively:

```javascript
await $`echo src/**/*.ts`;
```

Globs expand cross-platform without relying on the host shell, which means they work identically on Windows (where `cmd.exe` has no native glob support).

## Error Handling

By default, Bun Shell throws a `ShellError` when a command exits with a non-zero code:

```javascript
try {
  await $`exit 1`;
} catch (err) {
  console.log(err.exitCode); // 1
  console.log(err.stderr.toString());
}
```

If you want to handle failures without exceptions, call `.nothrow()`:

```javascript
const result = await $`cat nonexistent.txt`.nothrow();
if (result.exitCode !== 0) {
  console.log("File not found");
}
```

You can also set `.throws(false)` globally to disable exceptions for all commands.

## Environment Variables and Configuration

Set environment variables per-command using `.env()`:

```javascript
await $`echo $DATABASE_URL`.env({ DATABASE_URL: "postgres://localhost/mydb" });
```

Change the working directory with `.cwd()`:

```javascript
await $`ls`.cwd("/tmp");
```

These methods chain cleanly:

```javascript
await $`npm run build`
  .cwd("./packages/core")
  .env({ NODE_ENV: "production" });
```

## Bun Shell vs. Google's zx

Google's `zx` pioneered the idea of shell scripting in JavaScript, so how does Bun Shell compare?

| Feature | Bun Shell | zx |
|---|---|---|
| Runtime | Bun (native) | Node.js |
| Shell execution | Built-in parser, no subprocess | Spawns `/bin/sh` or `cmd.exe` |
| Cross-platform | Native Windows support | Requires shell compatibility layer |
| Escaping | Automatic via template literals | Automatic via template literals |
| Startup time | ~1ms (built into runtime) | ~50-200ms (Node boot + zx import) |
| Dependencies | Zero (built-in) | Several npm packages |
| Output formats | .text(), .json(), .lines(), .blob() | .stdout (string) |
| Install | Comes with Bun | `npm install zx` |

The fundamental difference is architectural. zx is a Node.js library that shells out to `/bin/sh`. Bun Shell is a shell implementation embedded in the runtime. This means Bun Shell is faster, more portable, and does not depend on the host operating system having a compatible shell.

That said, zx has a larger ecosystem and years of community-contributed utilities. If you are already on Node.js and cannot switch runtimes, zx remains a solid choice.

## Building a Real Script

Here is a practical example — a deployment script that builds a project, runs tests, and deploys:

```javascript
#!/usr/bin/env bun
import { $ } from "bun";

const branch = await $`git branch --show-current`.text();
console.log(`Deploying from branch: ${branch.trim()}`);

// Run tests first
await $`bun test`;

// Build
await $`bun run build`;

// Get the git hash for tagging
const hash = (await $`git rev-parse --short HEAD`.text()).trim();

// Deploy with environment context
await $`docker build -t myapp:${hash} .`;
await $`docker push myapp:${hash}`;

console.log(`Deployed myapp:${hash}`);
```

Save this as `deploy.ts`, run `chmod +x deploy.ts`, and execute it with `bun deploy.ts`. No bash, no Makefile, no platform worries.

## When to Use Bun Shell

Bun Shell is ideal when you need to automate filesystem operations, orchestrate CLI tools, write build scripts, or replace Makefiles. It gives you the conciseness of bash with the safety and expressiveness of JavaScript. If your project already uses Bun, there is zero reason to write bash scripts anymore.

The `Bun.$` API turns JavaScript into a first-class shell scripting language — and it might just be the last shell you ever need to learn.
