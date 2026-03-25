# Google's zx: Write Better Shell Scripts with JavaScript

Shell scripting is one of those skills every developer needs but few enjoy. Bash scripts are powerful yet notoriously unreadable, riddled with quoting pitfalls, and painful to debug. Google's **zx** library offers a compelling alternative: write your shell scripts in JavaScript (or TypeScript), with first-class support for running commands, handling pipes, and using the modern JS ecosystem — all without the ceremony of setting up a full Node.js project.

## What Is zx?

zx is an open-source tool created by Google that lets you write shell scripts using JavaScript. It wraps Node.js's `child_process` module behind an elegant tagged-template API, so you can invoke shell commands as naturally as you would in Bash while having the full power of JavaScript at your fingertips.

You install it globally with npm:

```bash
npm install -g zx
```

Then you create a `.mjs` file (or `.ts` for TypeScript) and run it:

```bash
zx ./deploy.mjs
```

Scripts can also include a shebang line so they run directly:

```js
#!/usr/bin/env zx

await $`echo "Hello from zx"`
```

No `require` statements, no boilerplate, no build step. Just write and run.

## The `$` Tagged Template: Shell Commands in JS

The core of zx is the `$` function used as a tagged template literal. It executes a shell command, returns a promise that resolves to the output, and throws on non-zero exit codes — exactly the behavior you want for scripting.

```js
const branch = await $`git branch --show-current`
console.log(`Current branch: ${branch}`)
```

The output object gives you access to `stdout`, `stderr`, and `exitCode`. Variables interpolated into the template are automatically escaped, which eliminates an entire class of shell injection bugs that plague traditional Bash scripts:

```js
const filename = "my file with spaces.txt"
await $`cat ${filename}`  // Properly quoted — no word splitting
```

You can pipe commands together using the `.pipe()` method:

```js
await $`cat package.json`.pipe($`grep name`)
```

Error handling uses standard JavaScript try/catch, which is far more intuitive than Bash's `set -e` and trap gymnastics:

```js
try {
  await $`git push origin main`
} catch (error) {
  console.error(`Push failed with code ${error.exitCode}`)
  console.error(error.stderr)
}
```

## Built-In Utilities

One of zx's biggest advantages over raw Node.js scripting is the set of utilities it provides out of the box, pre-imported and ready to use.

### `cd()` — Change Directories Safely

Unlike `process.chdir()`, zx's `cd` function works naturally within your script flow:

```js
cd('/tmp')
await $`pwd`  // /tmp
cd('..')
await $`pwd`  // /
```

### `fetch()` — HTTP Requests Without Dependencies

zx bundles `node-fetch`, so you can make HTTP requests without installing anything:

```js
const resp = await fetch('https://api.github.com/repos/google/zx')
const data = await resp.json()
console.log(`Stars: ${data.stargazers_count}`)
```

This is a game-changer for DevOps scripts that need to hit APIs, check health endpoints, or download artifacts.

### `chalk` — Colored Output

The popular `chalk` library is pre-imported, so you can add colored output without any setup:

```js
console.log(chalk.green('Deploy succeeded'))
console.log(chalk.red.bold('ERROR: Build failed'))
```

### `fs` — File System Operations

zx re-exports the `fs-extra` package as `fs`, giving you promisified file operations with convenience methods:

```js
const config = await fs.readJson('./config.json')
config.version = '2.0.0'
await fs.writeJson('./config.json', config, { spaces: 2 })
```

### Other Utilities

zx also bundles `os`, `path`, `minimist` (for argument parsing via `argv`), `question()` for interactive prompts, and `within()` for scoped context (so `cd` in a sub-function does not affect the parent scope).

## Top-Level Await

zx scripts use ES modules (`.mjs`) or TypeScript, which means top-level `await` works natively. There is no need to wrap everything in an async IIFE. You write sequential async code exactly the way you think about it:

```js
#!/usr/bin/env zx

const status = await $`git status --porcelain`

if (status.stdout.trim()) {
  await $`git add -A`
  await $`git commit -m "auto-commit"`
  await $`git push`
  console.log(chalk.green('Changes pushed'))
} else {
  console.log(chalk.yellow('Working tree clean'))
}
```

This reads like pseudocode. Compare that to the equivalent Bash with its arcane `[[ -z "$(...)" ]]` conditionals and you will see why developers are switching.

## zx vs. Bash

| Feature | Bash | zx |
|---|---|---|
| Variable quoting | Manual, error-prone | Automatic escaping |
| Error handling | `set -e`, traps | try/catch |
| HTTP requests | Requires curl/wget | Built-in `fetch()` |
| JSON parsing | Requires jq | Native JS objects |
| String manipulation | `sed`, `awk`, regex | JS string methods |
| Readability | Declines rapidly | Scales with complexity |
| Package ecosystem | Limited | Entire npm registry |

Bash still wins for trivial one-liners and environments where Node.js is not available. But the moment a script needs conditionals, loops, error handling, or API calls, zx provides a dramatically better developer experience.

## zx vs. Bun Shell

Bun introduced its own shell API (`Bun.$.` ) that looks similar to zx's `$` syntax. The key differences:

- **Runtime**: Bun Shell requires the Bun runtime; zx runs on Node.js, which is installed on virtually every server and CI environment already.
- **Maturity**: zx has been in production since 2021 with a large community. Bun Shell is newer and still stabilizing.
- **Portability**: Bun Shell implements its own shell interpreter for cross-platform consistency. zx delegates to the system shell, which means your scripts behave identically to commands you test in your terminal.
- **Ecosystem**: Both can use npm packages, but zx's bundled utilities (chalk, fs-extra, fetch, minimist) mean fewer imports for common scripting tasks.

If you are already using Bun as your runtime, Bun Shell is worth considering. For teams running Node.js, zx is the more practical choice today.

## Getting Started

Here is a real-world example — a deployment script that checks for uncommitted changes, runs tests, builds, and deploys:

```js
#!/usr/bin/env zx

const status = await $`git status --porcelain`
if (status.stdout.trim()) {
  console.log(chalk.red('Uncommitted changes detected. Aborting.'))
  process.exit(1)
}

console.log(chalk.blue('Running tests...'))
await $`npm test`

console.log(chalk.blue('Building...'))
await $`npm run build`

console.log(chalk.blue('Deploying...'))
await $`rsync -avz ./dist/ user@server:/var/www/app/`

console.log(chalk.green.bold('Deployment complete.'))
```

This script is readable, handles errors automatically (any failed command throws), and uses colored output — all in 15 lines with zero dependencies beyond zx itself.

## Conclusion

Google's zx bridges the gap between quick shell scripts and full application code. It gives you the brevity of Bash with the power of JavaScript: proper error handling, automatic escaping, HTTP requests, JSON manipulation, and access to the entire npm ecosystem. If you have ever stared at a 200-line Bash script wondering what it does, zx is the tool you have been waiting for. Install it, convert one script, and you will never want to go back.
