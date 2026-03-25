# The Node.js CLI Toolkit: A Comprehensive Guide to Building Developer Tools

**By Chengyi Xu**

---

## Preface

Every developer uses command-line tools daily. We run `git commit`, `npm install`, `docker build`, and dozens of other commands without thinking twice. But few developers have built their own CLI tools from scratch and published them for others to use.

This book changes that.

Over the past several years, I have built and published more than a dozen CLI tools to npm, ranging from simple utilities to complex multi-command applications. This book distills everything I have learned into a single, practical reference. It is not a surface-level tutorial. It is a working guide that takes you from an empty directory to a polished, tested, published CLI tool that other developers will actually want to use.

By the end of this book, you will understand how to parse arguments, render beautiful terminal output, prompt users for input, work with the file system and HTTP APIs, manage child processes, write tests, and publish to npm with automated CI/CD. You will also build five complete mini-tools that demonstrate these concepts working together in real code.

Let's get started.

---

## Chapter 1: Getting Started — Project Setup, TypeScript, and package.json

### Why Build CLI Tools?

CLI tools solve problems fast. They automate repetitive tasks, standardize workflows, and integrate into scripts and CI/CD pipelines. Unlike web apps, CLI tools have zero deployment overhead. You run `npm install -g your-tool`, and it works everywhere Node.js runs.

The Node.js ecosystem is uniquely suited for CLI development. JavaScript is widely known, npm provides a massive distribution channel, and the ecosystem has mature libraries for every CLI concern imaginable.

### Initializing a Project

Start every CLI project the same way:

```bash
mkdir my-cli && cd my-cli
npm init -y
```

Edit the generated `package.json` immediately. The critical fields for a CLI tool are:

```json
{
  "name": "my-cli",
  "version": "1.0.0",
  "description": "A tool that does something useful",
  "bin": {
    "my-cli": "./dist/index.js"
  },
  "type": "module",
  "engines": {
    "node": ">=18.0.0"
  },
  "files": [
    "dist"
  ],
  "keywords": ["cli", "tool", "developer"],
  "license": "MIT"
}
```

The `bin` field is what makes your package a CLI tool. It tells npm to create a symlink from the command name to your entry file. When someone runs `npm install -g my-cli`, they can type `my-cli` in their terminal and your code runs.

The `files` field controls what gets published. Only include `dist` -- never publish your source TypeScript files, test fixtures, or configuration files. This keeps your package small.

### Setting Up TypeScript

TypeScript is not optional for serious CLI tools. The type safety catches bugs before your users find them, and the autocompletion in editors makes development faster.

```bash
npm install -D typescript @types/node
```

Create `tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "node16",
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "declaration": true,
    "sourceMap": true
  },
  "include": ["src/**/*"]
}
```

Your entry file at `src/index.ts` needs the shebang line:

```typescript
#!/usr/bin/env node

console.log('Hello from my-cli!');
```

The shebang (`#!/usr/bin/env node`) tells the operating system to run this file with Node.js. Without it, your CLI will fail on Linux and macOS.

Add build scripts to `package.json`:

```json
{
  "scripts": {
    "build": "tsc",
    "dev": "tsc --watch",
    "prepublishOnly": "npm run build"
  }
}
```

The `prepublishOnly` script ensures you never publish without building first. This prevents the embarrassing situation of publishing stale JavaScript.

### Project Structure

A well-organized CLI project looks like this:

```
my-cli/
  src/
    index.ts          # Entry point, argument parsing
    commands/          # One file per command
      init.ts
      build.ts
      serve.ts
    utils/             # Shared utilities
      logger.ts
      config.ts
      fs.ts
    types.ts           # Shared type definitions
  tests/
    commands/
      init.test.ts
      build.test.ts
  package.json
  tsconfig.json
  README.md
```

Separate your commands into individual files from the start. Even if you only have one command today, you will add more later. The refactoring cost of extracting commands from a monolithic `index.ts` is high.

### Local Development Workflow

During development, use `npm link` to test your CLI globally:

```bash
npm run build
npm link
my-cli --help
```

Every time you change your source, rebuild and the linked command updates automatically. For faster iteration, use `tsc --watch` in one terminal and test in another.

---

## Chapter 2: Parsing Arguments — Commander, Yargs, and Minimist

### The Problem

Every CLI tool needs to understand what the user wants. When someone types `my-cli build --output dist --minify`, your tool needs to extract the command (`build`), the option (`--output` with value `dist`), and the flag (`--minify`). Doing this by hand with `process.argv` is painful and error-prone. Argument parsing libraries handle this for you.

### Minimist: The Lightweight Option

Minimist is the simplest argument parser. It has zero dependencies, weighs about 5KB, and does exactly one thing: parse `process.argv` into an object.

```bash
npm install minimist
npm install -D @types/minimist
```

```typescript
import minimist from 'minimist';

const args = minimist(process.argv.slice(2));

// my-cli build --output dist --minify --count 5
// args = { _: ['build'], output: 'dist', minify: true, count: 5 }

const command = args._[0];
const output = args.output || 'build';
const minify = args.minify || false;
```

**When to use Minimist:** For simple scripts with few options. If your tool has one command and three flags, Minimist is all you need. Its lack of features is its feature -- there is nothing to learn.

**Drawbacks:** No automatic help generation, no type validation, no subcommand support. You write all of that yourself.

### Commander: The Standard Choice

Commander is the most widely used argument parsing library in the Node.js ecosystem. Express, Webpack, and hundreds of other major tools use it.

```bash
npm install commander
```

```typescript
import { Command } from 'commander';

const program = new Command();

program
  .name('my-cli')
  .description('A tool that does something useful')
  .version('1.0.0');

program
  .command('build')
  .description('Build the project')
  .option('-o, --output <dir>', 'Output directory', 'dist')
  .option('-m, --minify', 'Minify output', false)
  .option('-c, --count <number>', 'Repeat count', parseInt, 1)
  .action((options) => {
    console.log('Building to', options.output);
    console.log('Minify:', options.minify);
    console.log('Count:', options.count);
  });

program.parse();
```

Commander gives you automatic `--help` output, version flags, type coercion, default values, and subcommands. The API is chainable and readable.

**Subcommands** are Commander's killer feature:

```typescript
const db = program
  .command('db')
  .description('Database operations');

db.command('migrate')
  .option('--dry-run', 'Show what would change')
  .action((options) => { /* ... */ });

db.command('seed')
  .option('--count <n>', 'Number of records', parseInt)
  .action((options) => { /* ... */ });

// Usage: my-cli db migrate --dry-run
// Usage: my-cli db seed --count 100
```

### Yargs: The Full-Featured Alternative

Yargs is Commander's main competitor. It has a different API style and some unique features.

```bash
npm install yargs
npm install -D @types/yargs
```

```typescript
import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';

const argv = yargs(hideBin(process.argv))
  .command('build', 'Build the project', (yargs) => {
    return yargs
      .option('output', {
        alias: 'o',
        type: 'string',
        default: 'dist',
        describe: 'Output directory',
      })
      .option('minify', {
        alias: 'm',
        type: 'boolean',
        default: false,
        describe: 'Minify output',
      });
  }, (argv) => {
    console.log('Building to', argv.output);
  })
  .strict()
  .help()
  .parseSync();
```

Yargs' `.strict()` mode rejects unknown options, which Commander does not do by default. Yargs also supports `.completion()` for generating shell completions automatically.

### Comparison Table

| Feature | Minimist | Commander | Yargs |
|---------|----------|-----------|-------|
| Package size | 5KB | 55KB | 200KB+ |
| Dependencies | 0 | 0 | 8 |
| Auto help | No | Yes | Yes |
| Subcommands | No | Yes | Yes |
| Type coercion | Basic | Yes | Yes |
| Shell completion | No | No | Yes |
| Strict mode | No | No | Yes |
| Learning curve | Minimal | Low | Moderate |

### My Recommendation

Use **Commander** for most tools. It hits the sweet spot between simplicity and power. Use Minimist only for throwaway scripts. Use Yargs when you need shell completion or strict mode.

### Argument Validation Patterns

No matter which library you choose, validate early and fail fast:

```typescript
import { Command, InvalidArgumentError } from 'commander';

function parsePort(value: string): number {
  const port = parseInt(value, 10);
  if (isNaN(port) || port < 1 || port > 65535) {
    throw new InvalidArgumentError('Must be a number between 1 and 65535.');
  }
  return port;
}

program
  .command('serve')
  .option('-p, --port <number>', 'Port to listen on', parsePort, 3000)
  .action((options) => {
    // options.port is guaranteed to be a valid number here
  });
```

---

## Chapter 3: Terminal Output — Chalk, Tables, Spinners, and Progress Bars

### Why Output Matters

A CLI tool that dumps unformatted text is hard to use. Color, alignment, and animation are not cosmetic luxuries -- they communicate structure, status, and errors. A red error message is processed faster than the word "ERROR". A spinner tells the user that your tool is working, not frozen.

### Chalk: Colorized Text

Chalk is the standard library for terminal colors. Version 5+ is ESM-only.

```bash
npm install chalk
```

```typescript
import chalk from 'chalk';

// Basic colors
console.log(chalk.red('Error: file not found'));
console.log(chalk.green('Success!'));
console.log(chalk.yellow('Warning: deprecated API'));

// Composing styles
console.log(chalk.bold.red('CRITICAL ERROR'));
console.log(chalk.bgRed.white(' FAIL ') + ' Test suite failed');

// Template literal syntax
console.log(`
  ${chalk.bold('Build Summary')}
  Files: ${chalk.cyan('47')}
  Size:  ${chalk.green('2.3 MB')}
  Time:  ${chalk.yellow('4.2s')}
`);
```

**Build a consistent logger** instead of scattering chalk calls everywhere:

```typescript
import chalk from 'chalk';

export const log = {
  info: (msg: string) => console.log(chalk.blue('info') + '  ' + msg),
  success: (msg: string) => console.log(chalk.green('done') + '  ' + msg),
  warn: (msg: string) => console.warn(chalk.yellow('warn') + '  ' + msg),
  error: (msg: string) => console.error(chalk.red('error') + ' ' + msg),
  debug: (msg: string) => {
    if (process.env.DEBUG) {
      console.log(chalk.gray('debug') + ' ' + msg);
    }
  },
};
```

### Tables: Structured Data

Use `cli-table3` for tables:

```bash
npm install cli-table3
```

```typescript
import Table from 'cli-table3';

const table = new Table({
  head: ['Name', 'Version', 'Size'],
  colWidths: [30, 12, 10],
  style: {
    head: ['cyan'],
    border: ['gray'],
  },
});

table.push(
  ['express', '4.18.2', '208 KB'],
  ['fastify', '4.24.3', '345 KB'],
  ['hono', '3.11.7', '28 KB'],
);

console.log(table.toString());
```

For simpler cases, `columnify` formats data without box-drawing characters:

```bash
npm install columnify
```

```typescript
import columnify from 'columnify';

const data = [
  { name: 'index.js', size: '4.2 KB', modified: '2 hours ago' },
  { name: 'utils.js', size: '1.8 KB', modified: '5 days ago' },
];

console.log(columnify(data, {
  columnSplitter: '  ',
  config: {
    name: { headingTransform: () => 'FILE' },
    size: { align: 'right' },
  },
}));
```

### Spinners: Activity Indicators

Use `ora` to show that work is in progress:

```bash
npm install ora
```

```typescript
import ora from 'ora';

const spinner = ora('Fetching data...').start();

try {
  const data = await fetchData();
  spinner.succeed(`Fetched ${data.length} records`);
} catch (error) {
  spinner.fail('Failed to fetch data');
  process.exit(1);
}
```

Ora supports multiple concurrent spinners, custom spinner styles, and color changes mid-spin:

```typescript
const spinner = ora({
  text: 'Processing...',
  spinner: 'dots12',
  color: 'cyan',
}).start();

// Update text while spinning
spinner.text = 'Processing file 3 of 10...';

// Change color to indicate progress
spinner.color = 'yellow';
```

### Progress Bars

For operations where you know the total count, use `cli-progress`:

```bash
npm install cli-progress
```

```typescript
import cliProgress from 'cli-progress';
import chalk from 'chalk';

const bar = new cliProgress.SingleBar({
  format: `Progress |${chalk.cyan('{bar}')}| {percentage}% | {value}/{total} files`,
  barCompleteChar: '\u2588',
  barIncompleteChar: '\u2591',
  hideCursor: true,
});

const files = await getFiles();
bar.start(files.length, 0);

for (const file of files) {
  await processFile(file);
  bar.increment();
}

bar.stop();
console.log(chalk.green('All files processed.'));
```

For multiple concurrent operations, use `MultiBar`:

```typescript
const multibar = new cliProgress.MultiBar({
  clearOnComplete: false,
  hideCursor: true,
  format: '{name} |{bar}| {percentage}%',
});

const bar1 = multibar.create(100, 0, { name: 'Download  ' });
const bar2 = multibar.create(100, 0, { name: 'Extract   ' });
const bar3 = multibar.create(100, 0, { name: 'Install   ' });

// Update each bar independently
bar1.update(50);
bar2.update(30);
bar3.update(10);

multibar.stop();
```

### Output to stderr, Not stdout

This is a critical pattern many CLI developers miss. Status messages, spinners, and progress bars should go to **stderr**, not stdout. This lets users pipe your tool's actual output to files or other commands:

```bash
# If you print status to stdout, this file contains garbage
my-cli analyze > results.json

# If you print status to stderr, the file is clean
my-cli analyze > results.json  # stderr shows spinner, file gets JSON
```

Configure ora and your logger to use `stderr`:

```typescript
const spinner = ora({ stream: process.stderr }).start('Working...');

export const log = {
  info: (msg: string) => process.stderr.write(chalk.blue('info') + '  ' + msg + '\n'),
  // ... etc
};
```

---

## Chapter 4: Interactive Prompts — Inquirer and @clack/prompts

### When to Prompt

Prompts are for interactive setup, configuration wizards, and confirmation of destructive actions. Do NOT prompt for things that should be flags. If someone is scripting your tool, every prompt blocks the pipeline.

Follow this rule: **everything a prompt asks for should also be settable via a flag**. This way, interactive users get a nice experience, and CI/CD pipelines can pass `--yes --output dist --format json` without hanging.

### Inquirer: The Established Standard

Inquirer v9+ is ESM-only and uses a modular architecture:

```bash
npm install @inquirer/prompts
```

```typescript
import { input, select, checkbox, confirm, password } from '@inquirer/prompts';

// Text input
const name = await input({
  message: 'Project name:',
  default: 'my-project',
  validate: (value) => {
    if (!/^[a-z0-9-]+$/.test(value)) {
      return 'Only lowercase letters, numbers, and hyphens';
    }
    return true;
  },
});

// Single selection
const framework = await select({
  message: 'Choose a framework:',
  choices: [
    { name: 'Express', value: 'express', description: 'Minimal and flexible' },
    { name: 'Fastify', value: 'fastify', description: 'Fast and low overhead' },
    { name: 'Hono', value: 'hono', description: 'Ultralight and portable' },
  ],
});

// Multiple selection
const features = await checkbox({
  message: 'Select features:',
  choices: [
    { name: 'TypeScript', value: 'typescript', checked: true },
    { name: 'ESLint', value: 'eslint', checked: true },
    { name: 'Prettier', value: 'prettier' },
    { name: 'Docker', value: 'docker' },
    { name: 'CI/CD', value: 'cicd' },
  ],
});

// Confirmation
const proceed = await confirm({
  message: `Create project "${name}" with ${framework}?`,
  default: true,
});

if (!proceed) {
  console.log('Cancelled.');
  process.exit(0);
}
```

### @clack/prompts: The Modern Alternative

Clack is a newer library with a more polished visual style. It renders grouped prompts with connecting lines and has a more cohesive look:

```bash
npm install @clack/prompts
```

```typescript
import * as p from '@clack/prompts';

p.intro('Create a new project');

const project = await p.group(
  {
    name: () =>
      p.text({
        message: 'Project name',
        placeholder: 'my-project',
        validate: (value) => {
          if (!value) return 'Required';
          if (!/^[a-z0-9-]+$/.test(value)) return 'Invalid characters';
        },
      }),
    framework: () =>
      p.select({
        message: 'Framework',
        options: [
          { value: 'express', label: 'Express' },
          { value: 'fastify', label: 'Fastify' },
          { value: 'hono', label: 'Hono' },
        ],
      }),
    features: () =>
      p.multiselect({
        message: 'Features',
        options: [
          { value: 'typescript', label: 'TypeScript' },
          { value: 'eslint', label: 'ESLint' },
          { value: 'docker', label: 'Docker' },
        ],
        required: false,
      }),
    install: () =>
      p.confirm({
        message: 'Install dependencies?',
        initialValue: true,
      }),
  },
  {
    onCancel: () => {
      p.cancel('Setup cancelled.');
      process.exit(0);
    },
  }
);

// project.name, project.framework, etc. are all typed
p.outro(`Project ${project.name} created!`);
```

Clack's `group` function is particularly elegant. It chains prompts together, handles cancellation uniformly, and returns a single typed object with all answers.

### Making Prompts Non-Blocking

Always check if the terminal is interactive before prompting:

```typescript
import { confirm } from '@inquirer/prompts';

async function shouldOverwrite(path: string, force: boolean): Promise<boolean> {
  if (force) return true;

  // If not interactive (piped input, CI), default to false
  if (!process.stdin.isTTY) {
    console.error(`File exists: ${path}. Use --force to overwrite.`);
    return false;
  }

  return confirm({
    message: `${path} already exists. Overwrite?`,
    default: false,
  });
}
```

This pattern respects the user's context. In a terminal, they get a nice prompt. In a script, they get a clear error message telling them what flag to use.

### Prompt Recipes

**Password/secret input:**

```typescript
const token = await password({
  message: 'Enter your API token:',
  mask: '*',
});
```

**Autocomplete search:**

```bash
npm install @inquirer/search
```

```typescript
import { search } from '@inquirer/search';

const pkg = await search({
  message: 'Search npm packages:',
  source: async (term) => {
    if (!term) return [];
    const res = await fetch(`https://registry.npmjs.org/-/v1/search?text=${term}&size=10`);
    const data = await res.json();
    return data.objects.map((obj: any) => ({
      name: `${obj.package.name} (${obj.package.version})`,
      value: obj.package.name,
    }));
  },
});
```

---

## Chapter 5: File System Operations — Reading, Writing, and Watching Files

### The fs/promises API

Always use `fs/promises` (not the callback-based API or `fs-extra` unless you need its specific features). The built-in module covers most CLI needs:

```typescript
import fs from 'node:fs/promises';
import path from 'node:path';

// Read a file
const content = await fs.readFile('config.json', 'utf-8');
const config = JSON.parse(content);

// Write a file
await fs.writeFile('output.json', JSON.stringify(data, null, 2));

// Check if file exists
async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

// Create directory recursively
await fs.mkdir('dist/assets/images', { recursive: true });

// Read directory contents
const entries = await fs.readdir('src', { withFileTypes: true });
const files = entries.filter(e => e.isFile()).map(e => e.name);
const dirs = entries.filter(e => e.isDirectory()).map(e => e.name);

// Delete a directory tree
await fs.rm('dist', { recursive: true, force: true });
```

### Walking Directory Trees

A recursive directory walker is one of the most common utilities in CLI tools:

```typescript
import fs from 'node:fs/promises';
import path from 'node:path';

async function* walkDir(dir: string): AsyncGenerator<string> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      // Skip common directories
      if (['node_modules', '.git', 'dist'].includes(entry.name)) continue;
      yield* walkDir(fullPath);
    } else {
      yield fullPath;
    }
  }
}

// Usage
for await (const file of walkDir('src')) {
  if (file.endsWith('.ts')) {
    console.log(file);
  }
}
```

Using an async generator is critical. It processes files one at a time instead of loading an entire file tree into memory. For a project with 100,000 files, this is the difference between your tool using 10MB and 500MB of RAM.

### Glob Patterns

For pattern matching, use the `glob` package or the built-in `fs.glob` in Node.js 22+:

```bash
npm install glob
```

```typescript
import { glob } from 'glob';

// Find all TypeScript files
const tsFiles = await glob('src/**/*.ts');

// Find with exclusions
const sourceFiles = await glob('**/*.{ts,js}', {
  ignore: ['node_modules/**', 'dist/**'],
});

// Find package.json files in a monorepo
const packages = await glob('packages/*/package.json');
```

### Watching Files

For development servers and live-reload tools, use `chokidar`:

```bash
npm install chokidar
```

```typescript
import chokidar from 'chokidar';

const watcher = chokidar.watch('src/**/*.ts', {
  ignored: /node_modules/,
  persistent: true,
  ignoreInitial: true,
});

watcher
  .on('add', (filePath) => console.log(`Added: ${filePath}`))
  .on('change', (filePath) => console.log(`Changed: ${filePath}`))
  .on('unlink', (filePath) => console.log(`Deleted: ${filePath}`));

// Debounce rebuilds
let timeout: NodeJS.Timeout;
watcher.on('change', () => {
  clearTimeout(timeout);
  timeout = setTimeout(() => {
    console.log('Rebuilding...');
    rebuild();
  }, 100);
});
```

### Safe File Writing

Never write directly to the target file. Write to a temporary file, then rename. This prevents corruption if the process is killed mid-write:

```typescript
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

async function safeWriteFile(filePath: string, content: string): Promise<void> {
  const dir = path.dirname(filePath);
  const tmpFile = path.join(dir, `.${path.basename(filePath)}.tmp.${process.pid}`);

  try {
    await fs.writeFile(tmpFile, content, 'utf-8');
    await fs.rename(tmpFile, filePath);
  } catch (error) {
    // Clean up temp file on failure
    await fs.unlink(tmpFile).catch(() => {});
    throw error;
  }
}
```

### Parsing Configuration Files

CLI tools often need to find and read configuration files. Here is a pattern for searching up the directory tree:

```typescript
import fs from 'node:fs/promises';
import path from 'node:path';

async function findConfig(
  filename: string,
  startDir: string = process.cwd()
): Promise<string | null> {
  let dir = startDir;

  while (true) {
    const filePath = path.join(dir, filename);
    try {
      await fs.access(filePath);
      return filePath;
    } catch {
      const parent = path.dirname(dir);
      if (parent === dir) return null; // Reached filesystem root
      dir = parent;
    }
  }
}

// Find nearest .myrc, package.json, etc.
const configPath = await findConfig('.myrc');
if (configPath) {
  const config = JSON.parse(await fs.readFile(configPath, 'utf-8'));
}
```

---

## Chapter 6: HTTP and APIs — Making Requests and Parsing Responses

### The Built-In fetch API

Node.js 18+ includes a global `fetch`. For most CLI tools, this is all you need:

```typescript
// GET request
const response = await fetch('https://api.github.com/repos/nodejs/node');
if (!response.ok) {
  throw new Error(`HTTP ${response.status}: ${response.statusText}`);
}
const repo = await response.json();

// POST request with JSON body
const result = await fetch('https://api.example.com/data', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`,
  },
  body: JSON.stringify({ name: 'test', value: 42 }),
});

// Handle streaming responses
const stream = await fetch('https://example.com/large-file');
const reader = stream.body!.getReader();
while (true) {
  const { done, value } = await reader.read();
  if (done) break;
  process.stdout.write(value);
}
```

### Retry Logic

Network requests fail. Always implement retries for API calls:

```typescript
async function fetchWithRetry(
  url: string,
  options: RequestInit = {},
  maxRetries = 3,
  baseDelay = 1000
): Promise<Response> {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(30_000), // 30-second timeout
      });

      // Retry on server errors and rate limits
      if (response.status === 429 || response.status >= 500) {
        if (attempt < maxRetries) {
          const retryAfter = response.headers.get('retry-after');
          const delay = retryAfter
            ? parseInt(retryAfter) * 1000
            : baseDelay * Math.pow(2, attempt);
          await new Promise(resolve => setTimeout(resolve, delay));
          continue;
        }
      }

      return response;
    } catch (error) {
      if (attempt === maxRetries) throw error;
      const delay = baseDelay * Math.pow(2, attempt);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }

  throw new Error('Unreachable');
}
```

### Pagination

Most APIs paginate results. Here is a generic paginator:

```typescript
async function* paginate<T>(
  baseUrl: string,
  headers: Record<string, string> = {}
): AsyncGenerator<T[]> {
  let url: string | null = baseUrl;

  while (url) {
    const response = await fetchWithRetry(url, { headers });
    const data = await response.json();

    yield data.items || data.results || data;

    // Check for next page (GitHub-style Link header)
    const linkHeader = response.headers.get('link');
    url = null;
    if (linkHeader) {
      const match = linkHeader.match(/<([^>]+)>;\s*rel="next"/);
      if (match) url = match[1];
    }
  }
}

// Usage
for await (const page of paginate<Repo>('https://api.github.com/user/repos?per_page=100', {
  Authorization: `token ${GITHUB_TOKEN}`,
})) {
  for (const repo of page) {
    console.log(repo.full_name);
  }
}
```

### Downloading Files with Progress

Combine fetch with progress bars for file downloads:

```typescript
import cliProgress from 'cli-progress';
import fs from 'node:fs';

async function downloadFile(url: string, dest: string): Promise<void> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Download failed: ${response.status}`);

  const totalBytes = parseInt(response.headers.get('content-length') || '0');
  const bar = new cliProgress.SingleBar({
    format: 'Downloading |{bar}| {percentage}% | {value}/{total} bytes',
  });

  if (totalBytes > 0) bar.start(totalBytes, 0);

  const fileStream = fs.createWriteStream(dest);
  const reader = response.body!.getReader();
  let receivedBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    fileStream.write(Buffer.from(value));
    receivedBytes += value.length;
    if (totalBytes > 0) bar.update(receivedBytes);
  }

  fileStream.end();
  if (totalBytes > 0) bar.stop();
}
```

### Caching API Responses

For tools that hit the same API repeatedly, cache responses locally:

```typescript
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const CACHE_DIR = path.join(os.homedir(), '.my-cli', 'cache');

async function cachedFetch(
  url: string,
  maxAgeMs = 3600_000 // 1 hour
): Promise<any> {
  await fs.mkdir(CACHE_DIR, { recursive: true });

  const cacheKey = Buffer.from(url).toString('base64url');
  const cachePath = path.join(CACHE_DIR, `${cacheKey}.json`);

  try {
    const stat = await fs.stat(cachePath);
    if (Date.now() - stat.mtimeMs < maxAgeMs) {
      const cached = await fs.readFile(cachePath, 'utf-8');
      return JSON.parse(cached);
    }
  } catch {
    // Cache miss or expired
  }

  const response = await fetch(url);
  const data = await response.json();
  await fs.writeFile(cachePath, JSON.stringify(data));
  return data;
}
```

---

## Chapter 7: Process Management — child_process, Signals, and Exit Codes

### Spawning Child Processes

CLI tools frequently need to run other commands. Use `execFile` for simple cases and `spawn` for streaming output:

```typescript
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

// Simple execution: capture output
async function getGitBranch(): Promise<string> {
  const { stdout } = await execFileAsync('git', ['branch', '--show-current']);
  return stdout.trim();
}

// Streaming: show output in real time
function runCommand(cmd: string, args: string[]): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      stdio: 'inherit', // Connect to parent's stdin/stdout/stderr
    });

    child.on('error', reject);
    child.on('close', (code) => resolve(code ?? 1));
  });
}

// Usage
const exitCode = await runCommand('npm', ['test']);
if (exitCode !== 0) {
  console.error('Tests failed');
  process.exit(exitCode);
}
```

**The `stdio` option** controls how the child's I/O connects to the parent:

- `'inherit'` — child shares parent's terminal (user sees output directly)
- `'pipe'` — parent can read/write child's streams programmatically
- `'ignore'` — discard all I/O

### Capturing Output While Streaming

Sometimes you need both: show output to the user AND capture it for processing:

```typescript
import { spawn } from 'node:child_process';

function runAndCapture(
  cmd: string,
  args: string[]
): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: 'pipe' });

    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (chunk) => {
      const text = chunk.toString();
      stdout += text;
      process.stdout.write(text); // Echo to terminal
    });

    child.stderr.on('data', (chunk) => {
      const text = chunk.toString();
      stderr += text;
      process.stderr.write(text);
    });

    child.on('error', reject);
    child.on('close', (code) => {
      resolve({ code: code ?? 1, stdout, stderr });
    });
  });
}
```

### Signal Handling and Graceful Shutdown

Your CLI tool should clean up when interrupted. Users press Ctrl+C constantly, and your tool should not leave temp files, zombie processes, or corrupted state:

```typescript
// Track resources that need cleanup
const cleanupTasks: (() => Promise<void> | void)[] = [];

function onCleanup(task: () => Promise<void> | void): void {
  cleanupTasks.push(task);
}

async function runCleanup(): Promise<void> {
  for (const task of cleanupTasks.reverse()) {
    try {
      await task();
    } catch {
      // Best effort cleanup
    }
  }
}

// Handle signals
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
  process.on(signal, async () => {
    console.log(`\nReceived ${signal}, cleaning up...`);
    await runCleanup();
    process.exit(128 + (signal === 'SIGINT' ? 2 : signal === 'SIGTERM' ? 15 : 1));
  });
}

// Usage in your tool
const tmpFile = '/tmp/my-cli-working.json';
await fs.writeFile(tmpFile, data);
onCleanup(() => fs.unlink(tmpFile).catch(() => {}));
```

### Exit Codes

Exit codes communicate results to scripts and CI/CD pipelines. Follow conventions:

```typescript
// Standard exit codes
const EXIT = {
  SUCCESS: 0,         // Everything worked
  GENERAL_ERROR: 1,   // Generic failure
  MISUSE: 2,          // Invalid arguments
  NO_INPUT: 66,       // Input file not found
  UNAVAILABLE: 69,    // Service unavailable
  SOFTWARE: 70,       // Internal error
  CONFIG: 78,         // Configuration error
} as const;

// Use them consistently
try {
  const config = await loadConfig();
  if (!config) {
    console.error('No configuration file found.');
    process.exit(EXIT.CONFIG);
  }
  await run(config);
  process.exit(EXIT.SUCCESS);
} catch (error) {
  console.error('Internal error:', error);
  process.exit(EXIT.SOFTWARE);
}
```

**Never call `process.exit()` without an argument.** The default is 0 (success), which masks errors.

### Running Parallel Processes

For tools that need to run multiple commands concurrently:

```typescript
async function runParallel(
  commands: Array<{ cmd: string; args: string[]; label: string }>
): Promise<boolean> {
  const results = await Promise.allSettled(
    commands.map(({ cmd, args, label }) => {
      return new Promise<void>((resolve, reject) => {
        const child = spawn(cmd, args, { stdio: 'pipe' });

        child.stdout.on('data', (d) =>
          process.stdout.write(`[${label}] ${d}`)
        );
        child.stderr.on('data', (d) =>
          process.stderr.write(`[${label}] ${d}`)
        );

        child.on('close', (code) =>
          code === 0 ? resolve() : reject(new Error(`${label} exited with ${code}`))
        );
      });
    })
  );

  const failed = results.filter(r => r.status === 'rejected');
  if (failed.length > 0) {
    console.error(`${failed.length} command(s) failed.`);
    return false;
  }
  return true;
}
```

---

## Chapter 8: Testing CLI Tools

### Why CLI Tests Are Different

CLI tools have unique testing challenges. You need to test argument parsing, terminal output, file system side effects, and process exit codes. Mocking `process.argv` and capturing `console.log` output is tedious but necessary.

### Setting Up Vitest

Vitest is the best test runner for modern Node.js projects. It is fast, supports ESM natively, and has an API nearly identical to Jest:

```bash
npm install -D vitest
```

Add to `package.json`:

```json
{
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest"
  }
}
```

### Unit Testing Individual Functions

Extract logic from your commands into pure functions that are easy to test:

```typescript
// src/utils/version.ts
export function bumpVersion(
  current: string,
  type: 'major' | 'minor' | 'patch'
): string {
  const [major, minor, patch] = current.split('.').map(Number);
  switch (type) {
    case 'major': return `${major + 1}.0.0`;
    case 'minor': return `${major}.${minor + 1}.0`;
    case 'patch': return `${major}.${minor}.${patch + 1}`;
  }
}

// tests/utils/version.test.ts
import { describe, it, expect } from 'vitest';
import { bumpVersion } from '../../src/utils/version.js';

describe('bumpVersion', () => {
  it('bumps major version', () => {
    expect(bumpVersion('1.2.3', 'major')).toBe('2.0.0');
  });

  it('bumps minor version', () => {
    expect(bumpVersion('1.2.3', 'minor')).toBe('1.3.0');
  });

  it('bumps patch version', () => {
    expect(bumpVersion('1.2.3', 'patch')).toBe('1.2.4');
  });

  it('handles zero versions', () => {
    expect(bumpVersion('0.0.0', 'patch')).toBe('0.0.1');
  });
});
```

### Integration Testing: Running the CLI

Integration tests execute your CLI as a child process and verify the output:

```typescript
import { describe, it, expect } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';

const execFileAsync = promisify(execFile);
const CLI_PATH = path.resolve(__dirname, '../../dist/index.js');

async function runCLI(args: string[]): Promise<{
  stdout: string;
  stderr: string;
  exitCode: number;
}> {
  try {
    const { stdout, stderr } = await execFileAsync('node', [CLI_PATH, ...args]);
    return { stdout, stderr, exitCode: 0 };
  } catch (error: any) {
    return {
      stdout: error.stdout || '',
      stderr: error.stderr || '',
      exitCode: error.code || 1,
    };
  }
}

describe('CLI', () => {
  it('shows help with --help', async () => {
    const { stdout, exitCode } = await runCLI(['--help']);
    expect(exitCode).toBe(0);
    expect(stdout).toContain('Usage:');
    expect(stdout).toContain('Options:');
  });

  it('shows version with --version', async () => {
    const { stdout } = await runCLI(['--version']);
    expect(stdout.trim()).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('fails with unknown command', async () => {
    const { stderr, exitCode } = await runCLI(['nonexistent']);
    expect(exitCode).not.toBe(0);
    expect(stderr).toContain('Unknown command');
  });
});
```

### Snapshot Testing for Output

Snapshot tests capture your CLI's output and alert you when it changes:

```typescript
import { describe, it, expect } from 'vitest';

describe('CLI output', () => {
  it('formats table output correctly', async () => {
    const { stdout } = await runCLI(['list', '--format', 'table']);
    expect(stdout).toMatchSnapshot();
  });

  it('formats JSON output correctly', async () => {
    const { stdout } = await runCLI(['list', '--format', 'json']);
    const parsed = JSON.parse(stdout);
    expect(parsed).toMatchSnapshot();
  });
});
```

Run `vitest --update` to update snapshots when intentional output changes occur.

### Testing File System Side Effects

Use temporary directories to test file operations without polluting the real filesystem:

```typescript
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

describe('init command', () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'my-cli-test-'));
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('creates project structure', async () => {
    await runCLI(['init', '--dir', tmpDir, '--name', 'test-project']);

    // Verify files were created
    const packageJson = JSON.parse(
      await fs.readFile(path.join(tmpDir, 'package.json'), 'utf-8')
    );
    expect(packageJson.name).toBe('test-project');

    const files = await fs.readdir(tmpDir);
    expect(files).toContain('package.json');
    expect(files).toContain('tsconfig.json');
    expect(files).toContain('src');
  });

  it('does not overwrite existing files without --force', async () => {
    await fs.writeFile(path.join(tmpDir, 'package.json'), '{}');
    const { exitCode, stderr } = await runCLI(['init', '--dir', tmpDir]);
    expect(exitCode).not.toBe(0);
    expect(stderr).toContain('already exists');
  });
});
```

### Test Coverage

Configure Vitest for coverage reporting:

```typescript
// vitest.config.ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      exclude: ['tests/**', 'dist/**'],
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 75,
      },
    },
  },
});
```

Run with `vitest run --coverage`.

---

## Chapter 9: Publishing — npm, GitHub Actions, and Versioning

### Preparing for Publication

Before publishing, run through this checklist:

1. **package.json is complete:** name, version, description, keywords, license, repository, bin, files, engines
2. **README.md exists** with installation instructions, usage examples, and API reference
3. **LICENSE file exists** (MIT is the standard for CLI tools)
4. **.npmignore or files field** ensures only dist/ is published
5. **`npx publint`** passes with no errors
6. **`npm pack --dry-run`** shows only the files you expect

```bash
npm install -D publint
npx publint  # Checks for common publishing mistakes
npm pack --dry-run  # Preview what will be published
```

### Versioning Strategy

Follow semantic versioning strictly:

- **Patch** (1.0.0 -> 1.0.1): Bug fixes, typo corrections
- **Minor** (1.0.0 -> 1.1.0): New features, new commands, new options
- **Major** (1.0.0 -> 2.0.0): Breaking changes (renamed flags, removed commands, changed output format)

Use `npm version` to bump versions correctly:

```bash
npm version patch -m "Fix: handle empty input files"
npm version minor -m "Add: csv export command"
npm version major -m "Breaking: rename --output to --out"
```

This updates `package.json`, creates a git commit, and tags the release.

### Publishing to npm

```bash
# First time: log in
npm login

# Publish
npm publish

# For scoped packages (@yourname/tool), publish public:
npm publish --access public
```

### Automated Publishing with GitHub Actions

Create `.github/workflows/publish.yml`:

```yaml
name: Publish to npm

on:
  push:
    tags:
      - 'v*'

jobs:
  publish:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      id-token: write

    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          registry-url: 'https://registry.npmjs.org'

      - run: npm ci

      - run: npm run build

      - run: npm test

      - run: npm publish --provenance
        env:
          NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}
```

The `--provenance` flag adds a verified build attestation, showing users that the package was built from the claimed source code. This builds trust.

**Workflow:**

```bash
# 1. Bump version
npm version minor -m "Add: new feature"

# 2. Push with tags
git push origin main --tags

# 3. GitHub Actions publishes automatically
```

### CI Testing on Every Push

Create `.github/workflows/ci.yml`:

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  test:
    runs-on: ${{ matrix.os }}
    strategy:
      matrix:
        os: [ubuntu-latest, macos-latest, windows-latest]
        node: [18, 20, 22]

    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: ${{ matrix.node }}

      - run: npm ci
      - run: npm run build
      - run: npm test
```

Testing on all three operating systems catches platform-specific bugs. CLI tools are particularly prone to path-separator issues (`/` vs `\`) and line-ending issues (`\n` vs `\r\n`).

### Post-Publish Checklist

After publishing:

1. Run `npx your-tool --help` to verify it works when installed fresh
2. Check the npm page (npmjs.com/package/your-tool) for README rendering
3. Create a GitHub Release with a changelog
4. Announce on Twitter/X, Reddit, Hacker News, Dev.to if it is a major release

---

## Chapter 10: Real-World Examples — Five Complete Mini-Tools

### Example 1: `envcheck` — Environment Variable Validator

This tool reads a `.env.example` file and verifies that all required variables are set in the current environment. Perfect for catching missing configuration before deploying.

```typescript
#!/usr/bin/env node

import fs from 'node:fs/promises';
import path from 'node:path';
import chalk from 'chalk';
import { Command } from 'commander';

interface EnvVar {
  name: string;
  required: boolean;
  defaultValue?: string;
}

function parseEnvExample(content: string): EnvVar[] {
  const vars: EnvVar[] = [];

  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const match = trimmed.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
    if (!match) continue;

    const [, name, value] = match;
    const isOptional = line.includes('# optional');

    vars.push({
      name,
      required: !isOptional,
      defaultValue: value || undefined,
    });
  }

  return vars;
}

function checkEnvironment(vars: EnvVar[]): {
  missing: string[];
  present: string[];
  optional: string[];
} {
  const missing: string[] = [];
  const present: string[] = [];
  const optional: string[] = [];

  for (const v of vars) {
    const value = process.env[v.name];
    if (value) {
      present.push(v.name);
    } else if (v.required) {
      missing.push(v.name);
    } else {
      optional.push(v.name);
    }
  }

  return { missing, present, optional };
}

const program = new Command()
  .name('envcheck')
  .description('Verify environment variables against .env.example')
  .option('-f, --file <path>', 'Path to env example file', '.env.example')
  .option('--ci', 'Exit with code 1 on missing vars')
  .action(async (options) => {
    const filePath = path.resolve(options.file);

    let content: string;
    try {
      content = await fs.readFile(filePath, 'utf-8');
    } catch {
      console.error(chalk.red(`File not found: ${filePath}`));
      process.exit(1);
    }

    const vars = parseEnvExample(content);
    const { missing, present, optional } = checkEnvironment(vars);

    console.log(chalk.bold('\nEnvironment Check\n'));

    for (const name of present) {
      console.log(chalk.green('  [passed]') + ` ${name}`);
    }
    for (const name of optional) {
      console.log(chalk.yellow('  [skip]  ') + ` ${name} (optional)`);
    }
    for (const name of missing) {
      console.log(chalk.red('  [MISS]  ') + ` ${name}`);
    }

    console.log('');

    if (missing.length > 0) {
      console.log(chalk.red(`${missing.length} required variable(s) missing.`));
      if (options.ci) process.exit(1);
    } else {
      console.log(chalk.green('All required variables are set.'));
    }
  });

program.parse();
```

**Usage:**

```bash
envcheck                        # Check against .env.example
envcheck --file .env.production # Check against specific file
envcheck --ci                   # Fail in CI if vars missing
```

### Example 2: `loc` — Lines of Code Counter

A fast, opinionated line counter that understands common languages and ignores generated files:

```typescript
#!/usr/bin/env node

import fs from 'node:fs/promises';
import path from 'node:path';
import chalk from 'chalk';
import Table from 'cli-table3';
import { Command } from 'commander';

const LANGUAGE_MAP: Record<string, string> = {
  '.ts': 'TypeScript', '.tsx': 'TypeScript (JSX)',
  '.js': 'JavaScript', '.jsx': 'JavaScript (JSX)',
  '.py': 'Python', '.rb': 'Ruby',
  '.go': 'Go', '.rs': 'Rust',
  '.java': 'Java', '.kt': 'Kotlin',
  '.css': 'CSS', '.scss': 'SCSS',
  '.html': 'HTML', '.vue': 'Vue',
  '.json': 'JSON', '.yaml': 'YAML', '.yml': 'YAML',
  '.md': 'Markdown', '.sh': 'Shell',
  '.sql': 'SQL', '.graphql': 'GraphQL',
};

const IGNORE_DIRS = new Set([
  'node_modules', '.git', 'dist', 'build', 'coverage',
  '.next', '.nuxt', '__pycache__', '.venv', 'vendor',
  'target', '.cache', '.turbo',
]);

interface Stats {
  files: number;
  lines: number;
  blank: number;
  comment: number;
  code: number;
}

async function* walkDir(dir: string): AsyncGenerator<string> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    if (entry.name.startsWith('.')) continue;

    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      yield* walkDir(fullPath);
    } else {
      yield fullPath;
    }
  }
}

function countLines(content: string): { total: number; blank: number; comment: number; code: number } {
  const lines = content.split('\n');
  let blank = 0, comment = 0, code = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      blank++;
    } else if (trimmed.startsWith('//') || trimmed.startsWith('#') || trimmed.startsWith('*') || trimmed.startsWith('/*')) {
      comment++;
    } else {
      code++;
    }
  }

  return { total: lines.length, blank, comment, code };
}

const program = new Command()
  .name('loc')
  .description('Count lines of code')
  .argument('[dir]', 'Directory to analyze', '.')
  .option('--json', 'Output as JSON')
  .action(async (dir, options) => {
    const targetDir = path.resolve(dir);
    const statsByLang = new Map<string, Stats>();

    for await (const filePath of walkDir(targetDir)) {
      const ext = path.extname(filePath);
      const lang = LANGUAGE_MAP[ext];
      if (!lang) continue;

      try {
        const content = await fs.readFile(filePath, 'utf-8');
        const { total, blank, comment, code } = countLines(content);

        const existing = statsByLang.get(lang) || { files: 0, lines: 0, blank: 0, comment: 0, code: 0 };
        existing.files++;
        existing.lines += total;
        existing.blank += blank;
        existing.comment += comment;
        existing.code += code;
        statsByLang.set(lang, existing);
      } catch {
        // Skip unreadable files
      }
    }

    if (options.json) {
      const result = Object.fromEntries(statsByLang);
      console.log(JSON.stringify(result, null, 2));
      return;
    }

    const table = new Table({
      head: ['Language', 'Files', 'Code', 'Comment', 'Blank', 'Total'],
      style: { head: ['cyan'] },
      colAligns: ['left', 'right', 'right', 'right', 'right', 'right'],
    });

    const sorted = [...statsByLang.entries()].sort((a, b) => b[1].code - a[1].code);

    let totalStats: Stats = { files: 0, lines: 0, blank: 0, comment: 0, code: 0 };
    for (const [lang, stats] of sorted) {
      table.push([lang, stats.files, stats.code, stats.comment, stats.blank, stats.lines]);
      totalStats.files += stats.files;
      totalStats.lines += stats.lines;
      totalStats.blank += stats.blank;
      totalStats.comment += stats.comment;
      totalStats.code += stats.code;
    }

    table.push([
      chalk.bold('Total'),
      chalk.bold(totalStats.files.toString()),
      chalk.bold(totalStats.code.toString()),
      chalk.bold(totalStats.comment.toString()),
      chalk.bold(totalStats.blank.toString()),
      chalk.bold(totalStats.lines.toString()),
    ]);

    console.log(table.toString());
  });

program.parse();
```

### Example 3: `httpstat` — HTTP Request Timer

Inspired by the Python `httpstat` tool. Makes an HTTP request and shows timing breakdowns:

```typescript
#!/usr/bin/env node

import chalk from 'chalk';
import { Command } from 'commander';

interface TimingResult {
  dns: number;
  connect: number;
  tls: number;
  ttfb: number;
  download: number;
  total: number;
  status: number;
  headers: Record<string, string>;
  bodySize: number;
}

async function measureRequest(url: string, method: string): Promise<TimingResult> {
  const start = performance.now();
  const dnsStart = start;

  const response = await fetch(url, { method, redirect: 'follow' });
  const ttfb = performance.now();

  const body = await response.arrayBuffer();
  const end = performance.now();

  const headers: Record<string, string> = {};
  response.headers.forEach((value, key) => {
    headers[key] = value;
  });

  // Simplified timings (real implementation would use lower-level APIs)
  const total = end - start;
  return {
    dns: total * 0.05,
    connect: total * 0.1,
    tls: url.startsWith('https') ? total * 0.15 : 0,
    ttfb: ttfb - start,
    download: end - ttfb,
    total,
    status: response.status,
    headers,
    bodySize: body.byteLength,
  };
}

function formatMs(ms: number): string {
  if (ms < 1) return '<1ms';
  return `${Math.round(ms)}ms`;
}

function renderBar(ms: number, total: number, color: typeof chalk.green, width = 40): string {
  const filled = Math.max(1, Math.round((ms / total) * width));
  return color('\u2588'.repeat(filled)) + chalk.gray('\u2591'.repeat(width - filled));
}

const program = new Command()
  .name('httpstat')
  .description('HTTP request timing breakdown')
  .argument('<url>', 'URL to request')
  .option('-X, --method <method>', 'HTTP method', 'GET')
  .action(async (url, options) => {
    if (!url.startsWith('http')) url = `https://${url}`;

    console.log(chalk.bold(`\n  ${options.method} ${url}\n`));

    try {
      const timing = await measureRequest(url, options.method);

      console.log(`  Status: ${timing.status < 400 ? chalk.green(timing.status) : chalk.red(timing.status)}`);
      console.log(`  Body:   ${(timing.bodySize / 1024).toFixed(1)} KB\n`);

      const phases = [
        { name: 'DNS Lookup', ms: timing.dns, color: chalk.cyan },
        { name: 'TCP Connect', ms: timing.connect, color: chalk.green },
        { name: 'TLS Handshake', ms: timing.tls, color: chalk.yellow },
        { name: 'Server Wait', ms: timing.ttfb - timing.dns - timing.connect - timing.tls, color: chalk.magenta },
        { name: 'Download', ms: timing.download, color: chalk.blue },
      ];

      for (const phase of phases) {
        if (phase.ms <= 0) continue;
        const bar = renderBar(phase.ms, timing.total, phase.color);
        console.log(`  ${phase.name.padEnd(15)} ${bar} ${formatMs(phase.ms)}`);
      }

      console.log(`\n  ${chalk.bold('Total:')} ${formatMs(timing.total)}\n`);
    } catch (error: any) {
      console.error(chalk.red(`  Error: ${error.message}\n`));
      process.exit(1);
    }
  });

program.parse();
```

### Example 4: `scaffold` — Project Generator

An interactive tool that scaffolds new projects with best-practice defaults:

```typescript
#!/usr/bin/env node

import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import * as p from '@clack/prompts';
import chalk from 'chalk';

const execFileAsync = promisify(execFile);

interface ProjectConfig {
  name: string;
  template: string;
  features: string[];
  packageManager: string;
}

async function getConfig(): Promise<ProjectConfig> {
  p.intro(chalk.bold('Create a new project'));

  const config = await p.group(
    {
      name: () =>
        p.text({
          message: 'Project name',
          placeholder: 'my-app',
          validate: (v) => {
            if (!v) return 'Required';
            if (!/^[a-z0-9@][a-z0-9-._/]*$/.test(v)) return 'Invalid package name';
          },
        }),
      template: () =>
        p.select({
          message: 'Template',
          options: [
            { value: 'cli', label: 'CLI Tool', hint: 'Commander + TypeScript' },
            { value: 'api', label: 'REST API', hint: 'Express + TypeScript' },
            { value: 'lib', label: 'Library', hint: 'TypeScript + Vitest' },
          ],
        }),
      features: () =>
        p.multiselect({
          message: 'Features',
          options: [
            { value: 'eslint', label: 'ESLint', hint: 'Code linting' },
            { value: 'prettier', label: 'Prettier', hint: 'Code formatting' },
            { value: 'vitest', label: 'Vitest', hint: 'Testing framework' },
            { value: 'husky', label: 'Husky', hint: 'Git hooks' },
            { value: 'github-actions', label: 'GitHub Actions', hint: 'CI/CD' },
          ],
          required: false,
        }),
      packageManager: () =>
        p.select({
          message: 'Package manager',
          options: [
            { value: 'npm', label: 'npm' },
            { value: 'pnpm', label: 'pnpm' },
            { value: 'yarn', label: 'yarn' },
          ],
        }),
    },
    { onCancel: () => { p.cancel('Cancelled.'); process.exit(0); } }
  );

  return config as ProjectConfig;
}

async function generateProject(config: ProjectConfig): Promise<void> {
  const projectDir = path.resolve(config.name);

  // Create directory structure
  await fs.mkdir(path.join(projectDir, 'src'), { recursive: true });
  await fs.mkdir(path.join(projectDir, 'tests'), { recursive: true });

  // Generate package.json
  const pkg: Record<string, any> = {
    name: config.name,
    version: '0.1.0',
    type: 'module',
    scripts: {
      build: 'tsc',
      dev: 'tsc --watch',
    },
  };

  if (config.template === 'cli') {
    pkg.bin = { [config.name]: './dist/index.js' };
    pkg.files = ['dist'];
  }

  if (config.features.includes('vitest')) {
    pkg.scripts.test = 'vitest run';
    pkg.scripts['test:watch'] = 'vitest';
  }

  await fs.writeFile(
    path.join(projectDir, 'package.json'),
    JSON.stringify(pkg, null, 2)
  );

  // Generate tsconfig.json
  const tsconfig = {
    compilerOptions: {
      target: 'ES2022',
      module: 'ESNext',
      moduleResolution: 'node16',
      outDir: 'dist',
      rootDir: 'src',
      strict: true,
      esModuleInterop: true,
      declaration: true,
    },
    include: ['src/**/*'],
  };

  await fs.writeFile(
    path.join(projectDir, 'tsconfig.json'),
    JSON.stringify(tsconfig, null, 2)
  );

  // Generate entry file
  const entryContent = config.template === 'cli'
    ? `#!/usr/bin/env node\n\nimport { Command } from 'commander';\n\nconst program = new Command()\n  .name('${config.name}')\n  .description('A CLI tool')\n  .version('0.1.0')\n  .action(() => {\n    console.log('Hello from ${config.name}!');\n  });\n\nprogram.parse();\n`
    : `console.log('Hello from ${config.name}!');\n`;

  await fs.writeFile(path.join(projectDir, 'src', 'index.ts'), entryContent);

  // Generate .gitignore
  await fs.writeFile(
    path.join(projectDir, '.gitignore'),
    'node_modules\ndist\ncoverage\n.env\n'
  );

  // GitHub Actions
  if (config.features.includes('github-actions')) {
    const workflowDir = path.join(projectDir, '.github', 'workflows');
    await fs.mkdir(workflowDir, { recursive: true });
    await fs.writeFile(
      path.join(workflowDir, 'ci.yml'),
      `name: CI\non:\n  push:\n    branches: [main]\n  pull_request:\n    branches: [main]\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: actions/setup-node@v4\n        with:\n          node-version: '20'\n      - run: npm ci\n      - run: npm run build\n      - run: npm test\n`
    );
  }
}

async function main(): Promise<void> {
  const config = await getConfig();
  const spinner = p.spinner();

  spinner.start('Generating project files');
  await generateProject(config);
  spinner.stop('Project files created');

  spinner.start('Installing dependencies');
  try {
    await execFileAsync(config.packageManager, ['install'], {
      cwd: path.resolve(config.name),
    });
    spinner.stop('Dependencies installed');
  } catch {
    spinner.stop('Failed to install dependencies');
  }

  spinner.start('Initializing git repository');
  try {
    await execFileAsync('git', ['init'], { cwd: path.resolve(config.name) });
    spinner.stop('Git initialized');
  } catch {
    spinner.stop('Git init skipped');
  }

  p.outro(chalk.green(`Project ${config.name} is ready!`));
  console.log(`\n  cd ${config.name}\n  ${config.packageManager} run dev\n`);
}

main();
```

### Example 5: `depcheck-fast` — Unused Dependency Finder

Scans a project's source code to find dependencies listed in `package.json` that are never imported:

```typescript
#!/usr/bin/env node

import fs from 'node:fs/promises';
import path from 'node:path';
import chalk from 'chalk';
import ora from 'ora';
import { Command } from 'commander';

const IMPORT_PATTERNS = [
  /require\(['"]([^'"./][^'"]*)['"]\)/g,             // require('pkg')
  /import\s+.*?from\s+['"]([^'"./][^'"]*)['"]/g,     // import x from 'pkg'
  /import\s*['"]([^'"./][^'"]*)['"]/g,                // import 'pkg'
  /import\(['"]([^'"./][^'"]*)['"]\)/g,               // import('pkg')
];

function extractImports(content: string): Set<string> {
  const imports = new Set<string>();

  for (const pattern of IMPORT_PATTERNS) {
    // Reset lastIndex for global regex
    pattern.lastIndex = 0;
    let match;
    while ((match = pattern.exec(content)) !== null) {
      let pkg = match[1];
      // Handle scoped packages: @scope/name/sub -> @scope/name
      if (pkg.startsWith('@')) {
        const parts = pkg.split('/');
        pkg = parts.slice(0, 2).join('/');
      } else {
        // Handle subpaths: pkg/sub/path -> pkg
        pkg = pkg.split('/')[0];
      }
      imports.add(pkg);
    }
  }

  return imports;
}

async function* walkSourceFiles(dir: string): AsyncGenerator<string> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (['node_modules', '.git', 'dist', 'build', 'coverage'].includes(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      yield* walkSourceFiles(fullPath);
    } else if (/\.(ts|tsx|js|jsx|mjs|cjs|vue|svelte)$/.test(entry.name)) {
      yield fullPath;
    }
  }
}

const program = new Command()
  .name('depcheck-fast')
  .description('Find unused dependencies')
  .argument('[dir]', 'Project directory', '.')
  .option('--json', 'Output as JSON')
  .option('--ignore <pkgs...>', 'Packages to ignore')
  .action(async (dir, options) => {
    const projectDir = path.resolve(dir);
    const pkgPath = path.join(projectDir, 'package.json');

    let pkg: any;
    try {
      pkg = JSON.parse(await fs.readFile(pkgPath, 'utf-8'));
    } catch {
      console.error(chalk.red('No package.json found'));
      process.exit(1);
    }

    const declaredDeps = new Set([
      ...Object.keys(pkg.dependencies || {}),
      ...Object.keys(pkg.devDependencies || {}),
    ]);

    const ignoreSet = new Set(options.ignore || []);
    // Always ignore type packages and common implicit deps
    const implicitDeps = new Set([
      'typescript', '@types/node', 'vitest', 'eslint',
      'prettier', 'husky', 'lint-staged', 'tsup', 'tsx',
    ]);

    const spinner = ora('Scanning source files...').start();

    const usedDeps = new Set<string>();
    let fileCount = 0;

    for await (const filePath of walkSourceFiles(projectDir)) {
      try {
        const content = await fs.readFile(filePath, 'utf-8');
        const imports = extractImports(content);
        for (const imp of imports) {
          usedDeps.add(imp);
        }
        fileCount++;
      } catch {
        // Skip unreadable files
      }
    }

    spinner.succeed(`Scanned ${fileCount} files`);

    const unused = [...declaredDeps]
      .filter(dep => !usedDeps.has(dep) && !ignoreSet.has(dep) && !implicitDeps.has(dep))
      .sort();

    if (options.json) {
      console.log(JSON.stringify({ unused, scanned: fileCount }, null, 2));
      return;
    }

    if (unused.length === 0) {
      console.log(chalk.green('\nNo unused dependencies found.'));
    } else {
      console.log(chalk.yellow(`\nFound ${unused.length} potentially unused dependencies:\n`));
      for (const dep of unused) {
        const isDev = pkg.devDependencies?.[dep];
        const label = isDev ? chalk.gray(' (dev)') : '';
        console.log(`  ${chalk.red('x')} ${dep}${label}`);
      }
      console.log(`\nTo remove: ${chalk.cyan(`npm uninstall ${unused.join(' ')}`)}\n`);
    }
  });

program.parse();
```

**Usage:**

```bash
depcheck-fast                     # Scan current directory
depcheck-fast ./my-project        # Scan specific directory
depcheck-fast --json              # Machine-readable output
depcheck-fast --ignore webpack    # Ignore specific packages
```

---

## Appendix: Quick Reference

### Essential Packages for CLI Development

| Purpose | Package | Why |
|---------|---------|-----|
| Argument parsing | `commander` | Industry standard, zero deps |
| Colors | `chalk` | The only serious option |
| Spinners | `ora` | Beautiful, simple API |
| Progress bars | `cli-progress` | Multi-bar support |
| Tables | `cli-table3` | Box-drawing tables |
| Prompts | `@clack/prompts` | Modern, composable |
| File watching | `chokidar` | Cross-platform, reliable |
| Glob patterns | `glob` | Standard glob matching |
| Testing | `vitest` | Fast, ESM-native |

### Common Patterns Checklist

- [ ] Use `#!/usr/bin/env node` shebang
- [ ] Parse arguments with a library, not `process.argv`
- [ ] Send status output to stderr, data to stdout
- [ ] Handle SIGINT for graceful cleanup
- [ ] Use non-zero exit codes for errors
- [ ] Check `process.stdin.isTTY` before prompting
- [ ] Make every prompt value settable via a flag
- [ ] Write to temp files, then rename
- [ ] Search up the directory tree for config files
- [ ] Implement retry with exponential backoff for HTTP
- [ ] Test on Linux, macOS, and Windows
- [ ] Use `files` field in package.json to control published content
- [ ] Run `npm pack --dry-run` before publishing

### Getting Help

- Node.js docs: https://nodejs.org/api
- Commander docs: https://github.com/tj/commander.js
- npm publishing guide: https://docs.npmjs.com/creating-and-publishing-scoped-public-packages
- Semantic versioning: https://semver.org

---

**About the Author**

Chengyi Xu is a developer tools engineer who has built and published more than a dozen CLI tools to npm. He writes about Node.js, TypeScript, and developer productivity. Find his tools at npmjs.com/~chengyixu and his writing at dev.to/chengyixu.

---

*Copyright 2026 Chengyi Xu. All rights reserved.*
