# Node.js tty: Terminal Detection and Raw Mode for CLI Tools

Building robust CLI tools in Node.js means handling a fundamental question: is your program running in an interactive terminal, or is it being piped, redirected, or executed by another process? The `tty` module and related APIs give you everything you need to detect terminal context, read raw keystrokes, respond to terminal dimensions, and degrade gracefully when no terminal is present.

## Detecting a Terminal with `process.stdout.isTTY` and `tty.isatty()`

Node.js exposes two complementary ways to check whether a file descriptor is connected to a terminal.

The simplest check is the `isTTY` property on standard streams:

```js
if (process.stdout.isTTY) {
  console.log('Running in a terminal');
} else {
  console.log('Output is piped or redirected');
}
```

`process.stdout.isTTY` is `true` when stdout is connected to a TTY device and `undefined` otherwise. The same property exists on `process.stdin` and `process.stderr`. A critical detail: each stream is independent. Your program might have `stdin` piped from a file while `stdout` still points at the terminal, so always check the specific stream you care about.

The `tty` module provides a lower-level alternative:

```js
const tty = require('node:tty');

console.log(tty.isatty(0)); // stdin
console.log(tty.isatty(1)); // stdout
console.log(tty.isatty(2)); // stderr
```

`tty.isatty()` accepts a raw file descriptor number and returns a boolean. This is useful when you are working with file descriptors directly rather than Node.js stream objects.

In practice, most CLI tools check `process.stdout.isTTY` because it is expressive and does not require importing the `tty` module. The pattern appears everywhere in the ecosystem — libraries like `chalk`, `ora`, and `ink` all use it internally to decide whether to enable their features.

## When to Disable Colors, Spinners, and Interactive Output

Terminal detection drives one of the most important UX decisions in CLI design: whether to render rich output.

```js
const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const useSpinner = process.stderr.isTTY;

if (useColor) {
  process.stdout.write('\x1b[32mSuccess\x1b[0m\n');
} else {
  process.stdout.write('Success\n');
}
```

When stdout is piped to another program or redirected to a file, ANSI escape codes become garbage characters in the output. Spinners that overwrite lines with carriage returns produce unreadable logs. Progress bars that rely on cursor movement break entirely.

The rule is straightforward: if `isTTY` is falsy on a stream, treat that stream as a plain text channel. Write spinners and progress indicators to stderr (which often remains connected to the terminal even when stdout is redirected), and strip ANSI codes from stdout output.

Respect `NO_COLOR` (https://no-color.org/) as well. Some users set this environment variable to explicitly request plain output even in interactive terminals.

## Raw Mode for Keypress Handling

By default, terminal input is line-buffered — your program receives data only when the user presses Enter. Raw mode disables this buffering, giving you each keystroke immediately.

```js
const readline = require('node:readline');

if (process.stdin.isTTY) {
  process.stdin.setRawMode(true);
  process.stdin.resume();
  readline.emitKeypressEvents(process.stdin);

  process.stdin.on('keypress', (str, key) => {
    if (key.ctrl && key.name === 'c') {
      process.exit();
    }
    console.log(`Key pressed: ${key.name || str}`);
  });
}
```

`setRawMode(true)` is only available on TTY streams — calling it on a piped stdin throws an error, which is why the `isTTY` guard is essential. In raw mode, Ctrl+C no longer automatically sends SIGINT, so you must handle it yourself or your program becomes unkillable from the keyboard.

Raw mode powers interactive prompts, menu navigation with arrow keys, vim-style keybindings, and any UI that responds to individual keystrokes without waiting for Enter. Libraries like `inquirer` and `prompts` use raw mode internally for their selection menus and confirm dialogs.

When you are done with raw mode, always restore it:

```js
process.stdin.setRawMode(false);
process.stdin.pause();
```

Failing to restore cooked mode before exiting can leave the user's terminal in a broken state where typed characters are not echoed.

## Terminal Dimensions and Resize Events

CLI tools that render tables, boxes, or any width-dependent layout need to know the terminal size.

```js
if (process.stdout.isTTY) {
  const [columns, rows] = [process.stdout.columns, process.stdout.rows];
  console.log(`Terminal size: ${columns}x${rows}`);
}
```

`process.stdout.columns` and `process.stdout.rows` give you the current dimensions in characters. These properties are only defined on TTY streams — another reason to check `isTTY` first.

Terminals can be resized at any time. Node.js emits a `resize` event on the stdout stream when this happens:

```js
process.stdout.on('resize', () => {
  console.log(`Resized to ${process.stdout.columns}x${process.stdout.rows}`);
});
```

Responsive CLI tools listen for this event and re-render their output. A progress bar should recalculate its width. A table should adjust column sizes. A full-screen TUI application should redraw its entire layout.

When stdout is not a terminal, `columns` and `rows` are `undefined`. Provide sensible defaults:

```js
const width = process.stdout.columns || 80;
const height = process.stdout.rows || 24;
```

The values 80 and 24 are the traditional default terminal dimensions and a safe fallback for piped output.

## The `tty.ReadStream` and `tty.WriteStream` Classes

Under the hood, when Node.js detects that stdin is a terminal, it creates `process.stdin` as an instance of `tty.ReadStream`. Similarly, stdout and stderr become instances of `tty.WriteStream`. These classes extend `net.Socket` with terminal-specific functionality.

`tty.WriteStream` provides `clearLine()`, `clearScreenDown()`, `cursorTo()`, `moveCursor()`, and `getWindowSize()` — methods for direct cursor manipulation:

```js
if (process.stdout.isTTY) {
  process.stdout.cursorTo(0);      // move cursor to column 0
  process.stdout.clearLine(1);     // clear from cursor to end of line
  process.stdout.write('Updated'); // overwrite current line
}
```

These methods are how spinners and progress bars achieve in-place updates without scrolling the terminal. When your stream is not a TTY, these methods do not exist on the stream object, so calling them would throw.

## Putting It All Together

A well-behaved CLI tool follows a consistent pattern:

```js
const isInteractive = process.stdin.isTTY && process.stdout.isTTY;
const width = process.stdout.columns || 80;
const useColor = process.stdout.isTTY && !process.env.NO_COLOR;

if (isInteractive) {
  // Full interactive mode: colors, spinners, keypress handling
  startInteractiveUI();
} else {
  // Scripting mode: plain text, no cursor manipulation, machine-parseable
  startBatchMode();
}
```

Check every stream independently. Default to safe plain output. Guard every `setRawMode` call and cursor manipulation behind `isTTY` checks. Listen for resize events when rendering width-dependent content. Restore terminal state on exit.

The `tty` module is small, but it is the foundation that separates a fragile script from a professional CLI tool. Master these APIs and your tools will work correctly whether they are run by a human in a terminal, piped through `jq`, invoked by a CI runner, or called from another Node.js process.
