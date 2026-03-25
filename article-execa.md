# execa: A Better child_process for CLI Tools

If you've ever built a CLI tool in Node.js, you've wrestled with the built-in `child_process` module. It works, but its callback-based API, inconsistent error handling, and cross-platform quirks make it frustrating to use in modern codebases. Enter **execa** -- a library that wraps `child_process` with a clean, promise-based interface designed for the way developers actually build tools today.

In this article, we'll explore why execa has become the default choice for running shell commands in Node.js, and walk through the features that make it indispensable.

## Why execa Over child_process

The built-in `child_process` module gives you `exec`, `execFile`, `spawn`, and `fork`. Each has different defaults, different return types, and different gotchas. `exec` buffers output and uses a shell by default. `spawn` streams output but doesn't use a shell. Error handling is split between the `error` event, the `exit` event, and the callback's error argument. It's a mess.

execa unifies all of this behind a single, consistent API. Here's what you get out of the box:

- **Promise-based by default.** No callbacks, no manual event wiring.
- **Rich error objects.** When a command fails, you get the exit code, signal, stdout, stderr, and the full command string -- all in one object.
- **Cross-platform shell handling.** Commands that work on macOS and Linux but break on Windows are handled transparently.
- **Streaming and piping built in.** You can stream output line-by-line or pipe between processes with a clean syntax.
- **Timeout and cancellation.** Kill long-running processes with a timeout or an AbortController.

## Basic Usage

Install execa:

```bash
npm install execa
```

The simplest usage mirrors what you'd do with `child_process.exec`, but with promises:

```javascript
import { execa } from 'execa';

const { stdout } = await execa('echo', ['hello world']);
console.log(stdout); // 'hello world'
```

Notice that arguments are passed as an array, not concatenated into a string. This avoids shell injection vulnerabilities and removes the need for manual escaping. execa uses `execFile` semantics under the hood by default -- no shell involved unless you explicitly ask for one.

If you need shell features like globbing or pipes at the shell level, pass the `shell` option:

```javascript
const { stdout } = await execa('echo hello && echo world', { shell: true });
console.log(stdout);
// 'hello\nworld'
```

But in most cases, you won't need this. execa provides its own piping mechanism that's safer and more flexible.

## Streaming stdout and stderr

For long-running commands, you don't want to buffer everything in memory. execa gives you access to the subprocess's streams directly:

```javascript
const subprocess = execa('npm', ['install']);

subprocess.stdout.pipe(process.stdout);
subprocess.stderr.pipe(process.stderr);

await subprocess;
```

You can also iterate over output line-by-line using the `iterable` option, which is perfect for processing structured output:

```javascript
for await (const line of execa('git', ['log', '--oneline']).iterable()) {
  console.log(`Commit: ${line}`);
}
```

This is dramatically cleaner than manually listening to `data` events on a `spawn` child process and handling chunk boundaries yourself.

## Piping Between Processes

Unix pipes are powerful, and execa brings that power into JavaScript without dropping to shell mode. You can pipe the output of one command into another using the `.pipe()` method:

```javascript
const { stdout } = await execa('git', ['log', '--oneline'])
  .pipe('grep', ['fix']);

console.log(stdout);
```

This runs `git log --oneline` and pipes its stdout into `grep fix`, exactly like `git log --oneline | grep fix` in a shell. The difference is that each command is invoked directly without a shell, so there's no risk of injection and no platform-specific shell behavior to worry about.

You can chain as many pipes as you need:

```javascript
const { stdout } = await execa('cat', ['data.csv'])
  .pipe('sort')
  .pipe('uniq');
```

## Timeout and Cancellation

Long-running or hanging processes are a common headache in CLI tools. execa handles both gracefully.

Set a timeout in milliseconds to automatically kill a process that runs too long:

```javascript
try {
  await execa('long-running-task', { timeout: 10000 });
} catch (error) {
  if (error.timedOut) {
    console.error('Process timed out after 10 seconds');
  }
}
```

For more dynamic control, use an `AbortController`:

```javascript
const controller = new AbortController();

setTimeout(() => controller.abort(), 5000);

try {
  await execa('server', ['start'], { signal: controller.signal });
} catch (error) {
  if (error.isCanceled) {
    console.log('Process was cancelled');
  }
}
```

This integrates cleanly with the standard `AbortController` API, so it works with any existing cancellation logic in your application.

## Cross-Platform Shell Handling

If you've ever shipped a CLI tool that works perfectly on macOS and then breaks on Windows, you know the pain. Path separators, shell syntax, and available commands all differ. execa smooths this over in several ways.

First, by not using a shell by default, execa sidesteps most shell compatibility issues. There's no `cmd.exe` vs `/bin/sh` discrepancy because no shell is invoked.

Second, when you do need a shell, execa normalizes behavior. The `shell: true` option picks the right shell for the platform automatically.

Third, execa handles the `PATHEXT` environment variable on Windows, so you can run commands like `npm` without specifying `npm.cmd` explicitly.

For tools that need to work everywhere, this is a significant reduction in platform-specific bugs.

## Error Handling with Rich Error Objects

This is where execa truly shines compared to `child_process`. When a command fails, the rejected promise contains an error object packed with context:

```javascript
try {
  await execa('git', ['checkout', 'nonexistent-branch']);
} catch (error) {
  console.log(error.command);      // 'git checkout nonexistent-branch'
  console.log(error.exitCode);     // 1
  console.log(error.stdout);       // ''
  console.log(error.stderr);       // "error: pathspec 'nonexistent-branch'..."
  console.log(error.failed);       // true
  console.log(error.timedOut);     // false
  console.log(error.isCanceled);   // false
  console.log(error.signal);       // undefined
}
```

Compare this with `child_process.exec`, where the error object gives you a message and an exit code, and you have to separately capture stdout and stderr through callback arguments. With execa, everything is in one place.

You can also use the `reject: false` option to prevent throwing on non-zero exit codes, which is useful when a non-zero exit is an expected outcome:

```javascript
const { exitCode } = await execa('grep', ['pattern', 'file.txt'], {
  reject: false,
});

if (exitCode === 1) {
  console.log('Pattern not found (expected)');
}
```

## When to Use execa

Use execa whenever you need to run external commands from Node.js. That includes CLI tools, build scripts, CI pipelines, dev servers, deployment automation, and anything else that shells out to another process.

The only case where you might stick with raw `child_process` is if you're in an environment where you cannot install dependencies -- but even then, execa's API is worth the extra 50KB.

For CLI tool authors in particular, execa eliminates an entire category of bugs related to shell parsing, platform differences, and error handling inconsistencies. It lets you focus on what your tool actually does instead of fighting with process management.

## A Quick Comparison

To see the difference concretely, here's how you'd run a command and handle failure with `child_process`:

```javascript
import { execFile } from 'node:child_process';

execFile('git', ['status'], (error, stdout, stderr) => {
  if (error) {
    console.error(`Exit code: ${error.code}`);
    console.error(`stderr: ${stderr}`);
    return;
  }
  console.log(stdout);
});
```

And with execa:

```javascript
import { execa } from 'execa';

try {
  const { stdout } = await execa('git', ['status']);
  console.log(stdout);
} catch (error) {
  console.error(`Exit code: ${error.exitCode}`);
  console.error(`stderr: ${error.stderr}`);
}
```

The execa version is async/await native, has consistent error properties, and doesn't split stderr into a separate callback argument. Multiply this improvement across every subprocess call in a CLI tool and the codebase clarity gains are substantial.

Install it, use it, and never look back.
