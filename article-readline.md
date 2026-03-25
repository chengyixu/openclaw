# Node.js readline: Line-by-Line Input Processing for CLI Tools

Building command-line tools in Node.js often means reading user input, processing files line by line, or providing interactive prompts. The built-in `readline` module handles all of these scenarios without any external dependencies. This guide walks through its core features — from basic interfaces to async iteration and custom autocompletion — so you can build polished CLI experiences with minimal effort.

## Creating a readline Interface

The `readline` module revolves around the `Interface` class, created via `readline.createInterface()`. At minimum, you provide an input stream. For interactive CLI tools, that stream is `process.stdin`:

```js
const readline = require('node:readline');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});
```

The `output` option tells readline where to write prompts and echoed input. When both `input` and `output` point to a TTY, readline automatically enables line editing, arrow-key navigation, and backspace handling — the basics users expect from any terminal application.

You can also pass configuration options like `terminal` (boolean to force or disable terminal behavior), `prompt` (the string displayed before each input line), and `crlfDelay` (controls how `\r\n` sequences are treated). Setting `crlfDelay: Infinity` ensures that `\r` followed by `\n` is always treated as a single newline, which matters when processing files created on Windows.

## Handling Input with the line Event

The most fundamental pattern is listening for `line` events. Each time the user presses Enter (or a newline appears in the input stream), readline emits a `line` event with the text content:

```js
rl.on('line', (input) => {
  const trimmed = input.trim();
  if (trimmed === 'quit') {
    rl.close();
    return;
  }
  console.log(`You entered: ${trimmed}`);
});

rl.on('close', () => {
  console.log('Session ended.');
  process.exit(0);
});
```

This pattern works for both interactive input and piped data. If you pipe a file into your script (`cat data.txt | node app.js`), readline fires a `line` event for every line in the file, then emits `close` when the stream ends. That duality makes it a natural fit for tools that need to work both interactively and in pipelines.

## Question and Answer Prompts

For structured prompts where you ask a question and wait for a single response, use `rl.question()`:

```js
rl.question('What is your project name? ', (answer) => {
  console.log(`Creating project: ${answer}`);
  rl.question('Description: ', (desc) => {
    console.log(`Description set to: ${desc}`);
    rl.close();
  });
});
```

Nesting callbacks gets unwieldy fast. The promise-based API, available since Node.js 17, cleans this up significantly:

```js
const readline = require('node:readline/promises');

async function setup() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const name = await rl.question('Project name: ');
  const desc = await rl.question('Description: ');
  const version = await rl.question('Version (1.0.0): ');

  rl.close();
  return { name, desc, version: version || '1.0.0' };
}
```

The promise-based `question()` returns a `Promise<string>` that resolves when the user submits their answer. Combined with `async/await`, you get clean, sequential prompt logic with no callback nesting.

## Async Iteration with for-await-of

Node.js readline interfaces are async iterables. This means you can use `for await...of` to process lines, which is particularly powerful for reading large files without loading them entirely into memory:

```js
const fs = require('node:fs');
const readline = require('node:readline');

async function processLog(filePath) {
  const fileStream = fs.createReadStream(filePath);
  const rl = readline.createInterface({
    input: fileStream,
    crlfDelay: Infinity,
  });

  let errorCount = 0;
  for await (const line of rl) {
    if (line.includes('ERROR')) {
      errorCount++;
      console.log(line);
    }
  }
  console.log(`Total errors found: ${errorCount}`);
}

processLog('/var/log/app.log');
```

Each iteration yields one line. Backpressure is handled automatically — readline pauses the underlying stream when the consumer is busy and resumes when it is ready for the next line. This makes it safe to process multi-gigabyte log files without worrying about memory exhaustion. The loop ends naturally when the input stream closes.

## Completer Functions for Autocomplete

Tab completion transforms a basic CLI tool into something that feels professional. Readline supports this through the `completer` option:

```js
function completer(linePartial) {
  const commands = ['deploy', 'build', 'test', 'lint', 'format', 'clean', 'help'];
  const hits = commands.filter((cmd) => cmd.startsWith(linePartial));
  return [hits.length ? hits : commands, linePartial];
}

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  completer,
});
```

The completer function receives the current line text and returns a two-element array: the first element is an array of matching completions, and the second is the substring being completed. When the user presses Tab, readline calls your completer and either fills in the match (if there is exactly one) or displays all options (if there are multiple).

For context-aware completion — say, completing subcommands after a main command — parse the line input to determine the current token position:

```js
function completer(line) {
  const tokens = line.split(' ');
  if (tokens.length <= 1) {
    const commands = ['git', 'npm', 'docker'];
    const hits = commands.filter((c) => c.startsWith(tokens[0]));
    return [hits, tokens[0]];
  }
  const subcommands = {
    git: ['commit', 'push', 'pull', 'status', 'log'],
    npm: ['install', 'run', 'test', 'publish'],
    docker: ['build', 'run', 'push', 'pull', 'ps'],
  };
  const subs = subcommands[tokens[0]] || [];
  const hits = subs.filter((s) => s.startsWith(tokens[1] || ''));
  return [hits, tokens[1] || ''];
}
```

## Managing History

Readline maintains an in-memory history of previous inputs, letting users press the up and down arrow keys to recall past entries. You can seed the history at creation time:

```js
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  history: ['deploy production', 'build --release', 'test --coverage'],
  historySize: 100,
});
```

The `historySize` option caps how many entries are retained (default is 30). For persistent history across sessions, read a history file at startup and write to it on close:

```js
const historyPath = path.join(os.homedir(), '.mytool_history');

let history = [];
try {
  history = fs.readFileSync(historyPath, 'utf8').split('\n').filter(Boolean);
} catch {}

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  history,
  historySize: 200,
});

rl.on('close', () => {
  fs.writeFileSync(historyPath, rl.history.join('\n'));
});
```

## Processing Large Files Line by Line

Combining `createReadStream` with readline is the standard Node.js pattern for processing large files efficiently. Unlike `fs.readFileSync`, which loads the entire file into a single buffer, this approach processes one line at a time:

```js
async function countLines(filePath) {
  const input = fs.createReadStream(filePath);
  const rl = readline.createInterface({ input, crlfDelay: Infinity });

  let count = 0;
  for await (const line of rl) {
    count++;
  }
  return count;
}
```

This works with files of any size. The stream reads chunks from disk, readline splits those chunks on newline boundaries, and your code sees clean, individual lines. Memory usage stays constant regardless of file size.

## Wrapping Up

The `readline` module covers the full spectrum of line-oriented I/O in Node.js. Use `question()` with promises for structured prompts, `line` events for continuous input processing, `for await...of` for memory-efficient file reading, and completer functions to add tab completion. It ships with Node.js, requires no installation, and handles the low-level details of terminal interaction so your CLI tool can focus on its actual purpose.
