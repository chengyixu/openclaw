# Building a CLI Tool with Node.js: From Zero to npm Publish

Every developer has that one repetitive workflow — scaffolding the same directory structure, pinging the same API, converting files in a specific way — that they automate with a shell alias or a hacky bash script. But bash scripts don't travel well. They break on Windows, they're hard to test, and they fall apart the moment you need user prompts or colored output. Node.js CLIs are the answer: they run everywhere Node runs, you can distribute them in a single `npm install -g`, and the ecosystem for building them is surprisingly mature. This guide walks you from an empty directory to a polished, tested, published npm package.

## Bootstrapping the Project

Start with a clean structure:

```bash
mkdir my-cli && cd my-cli
npm init -y
```

Edit `package.json` to declare your binary:

```json
{
  "name": "my-cli",
  "version": "1.0.0",
  "description": "A CLI tool that does something useful",
  "bin": {
    "mycli": "./src/index.js"
  },
  "type": "module",
  "engines": {
    "node": ">=18.0.0"
  },
  "files": [
    "src/"
  ]
}
```

The `bin` field maps a command name to an entry point. The `files` field restricts what gets published — keep it tight. Setting `"type": "module"` gives you native ES modules; it's 2024 and you should use them.

Create the entry point:

```bash
mkdir src
touch src/index.js
```

Add the shebang at the very top of `src/index.js`:

```js
#!/usr/bin/env node
```

This line tells Unix-like systems to execute the file with whatever `node` is on the PATH. Without it, users on macOS and Linux will get a "permission denied" or "bad interpreter" error.

Link the package locally for development:

```bash
npm link
```

Now `mycli` is available globally on your machine, pointing to your local source. Every change you make is live immediately.

## Parsing Arguments with Commander.js

`commander` is the de facto standard for CLI argument parsing. It handles flags, subcommands, help generation, and version output with minimal ceremony.

```bash
npm install commander
```

```js
#!/usr/bin/env node
import { program } from 'commander';

program
  .name('mycli')
  .description('A useful CLI tool')
  .version('1.0.0');

program
  .command('convert <inputFile>')
  .description('Convert a file to a different format')
  .option('-f, --format <format>', 'output format (json|yaml|toml)', 'json')
  .option('-o, --output <path>', 'output file path')
  .option('-v, --verbose', 'print detailed output')
  .action(async (inputFile, options) => {
    // options.format, options.output, options.verbose are all available here
    await convertFile(inputFile, options);
  });

program
  .command('validate <configFile>')
  .description('Validate a configuration file')
  .action(async (configFile) => {
    await validateConfig(configFile);
  });

program.parse();
```

Commander auto-generates `--help` output from your `.description()` and `.option()` calls. It also handles `--version` automatically. You get a professional help screen for free:

```
Usage: mycli [options] [command]

A useful CLI tool

Options:
  -V, --version                output the version number
  -h, --help                   display help for command

Commands:
  convert [options] <inputFile>  Convert a file to a different format
  validate <configFile>          Validate a configuration file
  help [command]                 display help for command
```

## Adding Color with Chalk

Terminal color is the difference between output that's instantly scannable and a wall of monochrome text.

```bash
npm install chalk
```

```js
import chalk from 'chalk';

// Semantic color helpers — define once, use everywhere
export const log = {
  info: (msg) => console.log(chalk.blue('ℹ'), msg),
  success: (msg) => console.log(chalk.green('✔'), msg),
  warn: (msg) => console.log(chalk.yellow('⚠'), msg),
  error: (msg) => console.error(chalk.red('✖'), msg),
  dim: (msg) => console.log(chalk.dim(msg)),
};

// Usage
log.success('File converted successfully');
log.error(`Failed to read ${chalk.bold(filename)}`);
log.dim('(use --verbose for details)');
```

A few principles for good CLI color use: errors always go to `stderr` (not `stdout`), so piping works correctly. Respect `NO_COLOR` and `--no-color` — Chalk handles this automatically in v5+. Don't use color as the only way to communicate meaning (accessibility matters in terminals too).

For progress indicators on long-running operations, reach for `ora`:

```bash
npm install ora
```

```js
import ora from 'ora';

async function convertFile(inputFile, options) {
  const spinner = ora(`Converting ${inputFile}...`).start();

  try {
    const result = await doConversion(inputFile, options.format);
    spinner.succeed(chalk.green(`Converted to ${result.outputPath}`));
  } catch (err) {
    spinner.fail(chalk.red(`Conversion failed: ${err.message}`));
    process.exit(1);
  }
}
```

## Interactive Prompts with Inquirer

Some CLIs need to ask questions — gathering configuration, confirming destructive actions, selecting from a list of options. Inquirer is the standard library for this.

```bash
npm install @inquirer/prompts
```

The modern `@inquirer/prompts` package exports individual prompt functions rather than a monolithic API, which is much cleaner:

```js
import { input, select, confirm, checkbox, password } from '@inquirer/prompts';

async function runSetupWizard() {
  const projectName = await input({
    message: 'What is your project name?',
    validate: (value) => {
      if (!value.trim()) return 'Project name cannot be empty';
      if (!/^[a-z0-9-]+$/.test(value)) return 'Use lowercase letters, numbers, and hyphens only';
      return true;
    },
  });

  const framework = await select({
    message: 'Which framework?',
    choices: [
      { name: 'React', value: 'react' },
      { name: 'Vue', value: 'vue' },
      { name: 'Svelte', value: 'svelte' },
      { name: 'Vanilla JS', value: 'vanilla' },
    ],
  });

  const features = await checkbox({
    message: 'Select features to include:',
    choices: [
      { name: 'TypeScript', value: 'typescript', checked: true },
      { name: 'ESLint', value: 'eslint', checked: true },
      { name: 'Prettier', value: 'prettier' },
      { name: 'Testing (Vitest)', value: 'testing' },
    ],
  });

  const confirmed = await confirm({
    message: `Create project "${projectName}" with ${framework}?`,
    default: true,
  });

  if (!confirmed) {
    log.warn('Aborted.');
    process.exit(0);
  }

  return { projectName, framework, features };
}
```

Always validate inputs — empty strings, invalid characters, paths that don't exist. Return `true` from a validator on success, or a string error message on failure. Inquirer will re-prompt automatically.

## Reading and Writing Files Safely

CLIs live and die by file operations. A few patterns that save you from common mistakes:

```js
import { readFile, writeFile, mkdir } from 'fs/promises';
import { resolve, dirname } from 'path';
import { existsSync } from 'fs';

async function safeWriteFile(filePath, content) {
  const absolutePath = resolve(filePath);
  const dir = dirname(absolutePath);

  // Ensure the directory exists
  await mkdir(dir, { recursive: true });

  // Don't silently overwrite — confirm if file exists
  if (existsSync(absolutePath)) {
    const overwrite = await confirm({
      message: `${absolutePath} already exists. Overwrite?`,
      default: false,
    });
    if (!overwrite) {
      log.warn('Skipped.');
      return;
    }
  }

  await writeFile(absolutePath, content, 'utf8');
  log.success(`Written to ${absolutePath}`);
}
```

Always use `resolve()` to turn user-provided paths into absolute paths. Never assume the current working directory.

## Handling Errors Gracefully

Unhandled errors that dump a stack trace are the mark of an amateur CLI. Handle them:

```js
// src/index.js — at the bottom, before program.parse()

process.on('unhandledRejection', (err) => {
  log.error(err instanceof Error ? err.message : String(err));
  if (process.env.DEBUG) console.error(err);
  process.exit(1);
});

// In each command action, wrap with try/catch
program
  .command('convert <inputFile>')
  .action(async (inputFile, options) => {
    try {
      await convertFile(inputFile, options);
    } catch (err) {
      log.error(err.message);
      if (options.verbose) console.error(err.stack);
      process.exit(1);
    }
  });
```

Use `process.exit(1)` for errors and `process.exit(0)` for clean exits. Anything that returns a non-zero exit code will cause CI pipelines and shell scripts to correctly treat the invocation as a failure.

## Testing CLI Tools

Testing CLIs is different from testing libraries — you're testing the whole process, including stdin/stdout behavior, exit codes, and file side effects.

```bash
npm install --save-dev vitest execa
```

`execa` lets you run your CLI as a child process and inspect its output:

```js
// tests/convert.test.js
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execa } from 'execa';
import { writeFile, rm, readFile } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';

const CLI = join(process.cwd(), 'src/index.js');
const FIXTURES = join(process.cwd(), 'tests/fixtures');

describe('convert command', () => {
  const inputFile = join(FIXTURES, 'test-input.yaml');
  const outputFile = join(FIXTURES, 'test-output.json');

  beforeEach(async () => {
    await writeFile(inputFile, 'name: test\nvalue: 42\n');
  });

  afterEach(async () => {
    await rm(outputFile, { force: true });
    await rm(inputFile, { force: true });
  });

  it('converts YAML to JSON', async () => {
    const result = await execa('node', [CLI, 'convert', inputFile, '-o', outputFile]);

    expect(result.exitCode).toBe(0);
    expect(existsSync(outputFile)).toBe(true);

    const content = JSON.parse(await readFile(outputFile, 'utf8'));
    expect(content).toEqual({ name: 'test', value: 42 });
  });

  it('exits with code 1 on missing input file', async () => {
    const result = await execa('node', [CLI, 'convert', 'nonexistent.yaml'], {
      reject: false,  // don't throw on non-zero exit
    });

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain('not found');
  });
});
```

Unit-test your core logic (the conversion function itself) separately from the CLI layer. Keep the command actions thin — they should just parse args and call into well-tested utility functions.

## Publishing to npm

### Pre-publish Checklist

1. Update `version` in `package.json` (or use `npm version patch|minor|major`)
2. Make sure `README.md` exists with installation and usage instructions
3. Check that `files` in `package.json` is correct — run `npm pack --dry-run` to see exactly what will be published
4. Add `.npmignore` or rely on `files` (prefer `files`)

```bash
npm pack --dry-run
```

This prints every file that will be included in the package. Scrutinize this output. You do not want to accidentally publish test fixtures, `.env` files, or your entire `node_modules`.

### Publishing

```bash
# First time: create an npm account if you haven't
npm login

# Publish
npm publish

# For scoped packages (e.g., @yourname/mycli):
npm publish --access public
```

### Semantic Versioning

Use `npm version` to bump and create a git tag in one step:

```bash
npm version patch    # 1.0.0 → 1.0.1 (bug fixes)
npm version minor    # 1.0.1 → 1.1.0 (new features, backward compatible)
npm version major    # 1.1.0 → 2.0.0 (breaking changes)
```

Each of these updates `package.json`, creates a commit, and tags it. Then push with tags:

```bash
git push && git push --tags
```

### Automate Publishing with GitHub Actions

```yaml
# .github/workflows/publish.yml
name: Publish to npm

on:
  push:
    tags:
      - 'v*'

jobs:
  publish:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          registry-url: 'https://registry.npmjs.org'
      - run: npm ci
      - run: npm test
      - run: npm publish
        env:
          NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}
```

Tag a release, and npm publish happens automatically. Add the `NPM_TOKEN` secret in your repo's settings (generate it at npmjs.com under Access Tokens → Automation type).

## Distribution Patterns: Making Your CLI Installable

### Global install (recommended for developer tools)

```bash
npm install -g mycli
mycli convert input.yaml
```

### `npx` for one-off use

Good CLIs are usable without installation:

```bash
npx mycli convert input.yaml
```

npx downloads and runs the latest version temporarily. For scaffolding tools (like `create-react-app`), this is often the primary distribution method. Make sure your CLI works as a one-shot execution — no side effects in global state, clean exit.

### Project-local install

For tools that are part of a project's workflow:

```json
{
  "devDependencies": {
    "mycli": "^1.0.0"
  },
  "scripts": {
    "convert": "mycli convert src/data.yaml"
  }
}
```

Users run `npm run convert` — the local `node_modules/.bin/mycli` is used automatically.

## Practical Takeaways

The gap between a script and a polished CLI is smaller than you think. A few high-leverage moves:

**Pick a narrow focus.** The best CLI tools do one thing extremely well. Scope creep is the enemy of usability.

**Generate help automatically.** Never write a help string manually — Commander generates it from your command definitions. Keep descriptions short and action-oriented.

**Test exit codes rigorously.** Scripts and CI pipelines depend on them. `process.exit(1)` on any error, `process.exit(0)` on clean exit, never exit 0 silently on failure.

**Respect `--quiet` and `--verbose`.** Power users need both extremes. By default, output only what's actionable.

**Write integration tests with `execa`.** Unit tests for logic, integration tests for the CLI layer. Both matter.

**Use `npm pack --dry-run` before every publish.** You'll catch accidentally included files before they become a public embarrassment.

The npm ecosystem puts your tool in front of millions of developers. A well-crafted CLI — clean UX, good error messages, a helpful README — gets starred, gets recommended, and gets used. The investment in doing it right compounds over time.
