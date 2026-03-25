# util.parseArgs: Node.js Built-in Argument Parsing (No Dependencies)

Command-line argument parsing has long been dominated by third-party packages like commander, yargs, and minimist. But since Node.js 18.3.0, the standard library includes `util.parseArgs` — a zero-dependency, built-in solution for parsing CLI arguments. If you are building Node.js CLI tools and want to eliminate unnecessary dependencies, `parseArgs` deserves your attention.

## The Case Against External Parsers

Every dependency you add to a CLI tool introduces supply chain risk, installation overhead, and maintenance burden. Packages like commander and yargs are excellent, but they pull in transitive dependencies, increase `node_modules` size, and require version tracking. For many CLI tools — especially simple ones — the built-in `parseArgs` function handles the job without any of that baggage.

## Getting Started with parseArgs

The function lives in the `node:util` module. No installation required.

```js
import { parseArgs } from 'node:util';

const { values, positionals } = parseArgs({
  args: process.argv.slice(2),
  options: {
    name: { type: 'string' },
    verbose: { type: 'boolean' },
  },
});

console.log(values);       // { name: 'Alice', verbose: true }
console.log(positionals);  // []
```

Running `node cli.js --name Alice --verbose` produces the expected output. The `args` property defaults to `process.argv.slice(2)` when omitted, so you can leave it out entirely in most cases.

## Option Types: String and Boolean

`parseArgs` supports exactly two types: `string` and `boolean`. This is intentional — it keeps the API surface small and predictable.

**Boolean options** accept no value. Their presence sets them to `true`:

```js
const config = {
  options: {
    debug: { type: 'boolean' },
    silent: { type: 'boolean' },
  },
};

// node cli.js --debug
// values: { debug: true, silent: undefined }
```

**String options** consume the next argument as their value:

```js
const config = {
  options: {
    output: { type: 'string' },
    format: { type: 'string' },
  },
};

// node cli.js --output build --format json
// values: { output: 'build', format: 'json' }
```

There is no built-in `number` type. If you need numeric arguments, parse the string yourself with `Number()` or `parseInt()`. This is a deliberate design choice — the parser handles syntax, your application handles semantics.

## Short Aliases

Most CLI tools support short flags like `-v` for `--verbose`. Define them with the `short` property:

```js
const config = {
  options: {
    verbose: { type: 'boolean', short: 'v' },
    output: { type: 'string', short: 'o' },
  },
};

// node cli.js -v -o dist
// values: { verbose: true, output: 'dist' }
```

Short flags can be combined: `-vo dist` works the same way, as long as only the last flag in the group is a string type.

## Default Values

Use the `default` property to set fallback values when an option is not provided:

```js
const config = {
  options: {
    port: { type: 'string', default: '3000' },
    host: { type: 'string', default: 'localhost' },
    cors: { type: 'boolean', default: false },
  },
};

// node cli.js
// values: { port: '3000', host: 'localhost', cors: false }
```

Defaults are applied before parsing, so provided arguments always override them.

## Strict Mode

By default, `parseArgs` runs in strict mode (`strict: true`). This means any unrecognized option throws an error:

```js
// node cli.js --unknown-flag
// ERR_PARSE_ARGS_UNKNOWN_OPTION: Unknown option '--unknown-flag'
```

This is a safety net. It catches typos and prevents silent misconfiguration. If you want to allow arbitrary flags — useful for wrapper scripts that forward arguments — set `strict: false`:

```js
const { values, positionals, tokens } = parseArgs({
  strict: false,
  args: process.argv.slice(2),
});
```

In non-strict mode, unrecognized options are still captured in `values`, and you get access to the raw `tokens` array for advanced processing.

## Positional Arguments

Arguments that are not associated with any flag are collected as positionals:

```js
const config = {
  options: {
    force: { type: 'boolean', short: 'f' },
  },
  allowPositionals: true,
};

const { values, positionals } = parseArgs(config);

// node cli.js build src/index.js -f
// values: { force: true }
// positionals: ['build', 'src/index.js']
```

You must explicitly set `allowPositionals: true` in strict mode. Without it, any positional argument throws an error. This prevents accidental misuse where a user forgets a flag prefix.

## Handling Multiple Values

When an option can appear multiple times, set `multiple: true`:

```js
const config = {
  options: {
    include: { type: 'string', multiple: true },
    exclude: { type: 'string', multiple: true, default: [] },
  },
};

// node cli.js --include src --include lib --include test
// values: { include: ['src', 'lib', 'test'], exclude: [] }
```

Without `multiple`, only the last occurrence is kept. With it, values accumulate into an array.

## The allowNegative Option

Boolean flags sometimes need explicit negation. The `allowNegative` option (available from Node.js 20.0.0) enables `--no-` prefixed flags:

```js
const config = {
  options: {
    color: { type: 'boolean', default: true },
  },
  allowNegative: true,
};

// node cli.js --no-color
// values: { color: false }
```

This is particularly useful for options that default to `true` — users can opt out with `--no-color`, `--no-cache`, or similar patterns that follow Unix conventions.

## Tokens: Low-Level Access

For advanced use cases, `parseArgs` can return a `tokens` array that gives you the raw parse tree:

```js
const { tokens } = parseArgs({
  options: { verbose: { type: 'boolean' } },
  tokens: true,
  args: ['--verbose', 'file.txt'],
  allowPositionals: true,
});

// tokens: [
//   { kind: 'option', name: 'verbose', rawName: '--verbose', index: 0, value: undefined },
//   { kind: 'positional', value: 'file.txt', index: 1 }
// ]
```

Tokens let you build custom validation, generate help text, or implement subcommand routing on top of `parseArgs`.

## When parseArgs Replaces Commander and Yargs

`parseArgs` is the right choice when:

- Your CLI has a flat structure with simple flags and positionals
- You want zero dependencies for a lightweight tool
- You are building internal tooling or scripts where fancy help output is unnecessary
- Supply chain security matters (fewer dependencies, fewer attack vectors)

It handles 80% of CLI parsing needs without any external code.

## When to Stick with Commander or Yargs

`parseArgs` does not include:

- **Automatic help generation** — no `--help` output is generated for you
- **Subcommand routing** — no built-in `program.command('init')` pattern
- **Coercion and validation** — no type coercion beyond string and boolean
- **Interactive prompts** — no built-in inquirer-style flows
- **Argument descriptions** — no way to attach help text to options

If your CLI has nested subcommands, needs rich `--help` output, or requires complex validation, commander and yargs still earn their place.

## A Complete Example

Here is a practical CLI tool using only `parseArgs`:

```js
#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { readFileSync } from 'node:fs';

const { values, positionals } = parseArgs({
  options: {
    output: { type: 'string', short: 'o', default: 'stdout' },
    format: { type: 'string', short: 'f', default: 'json' },
    pretty: { type: 'boolean', short: 'p', default: false },
    help: { type: 'boolean', short: 'h' },
  },
  allowPositionals: true,
});

if (values.help || positionals.length === 0) {
  console.log('Usage: convert <file> [--output path] [--format json|csv] [--pretty]');
  process.exit(0);
}

const input = readFileSync(positionals[0], 'utf-8');
const data = JSON.parse(input);

if (values.format === 'csv') {
  // CSV conversion logic
} else {
  const output = values.pretty ? JSON.stringify(data, null, 2) : JSON.stringify(data);
  if (values.output === 'stdout') {
    console.log(output);
  }
}
```

No dependencies. No install step for the parser. It just works.

## Conclusion

`util.parseArgs` fills a gap that existed in Node.js for over a decade. It is not a replacement for full-featured CLI frameworks, but it eliminates the need for external packages in the majority of command-line tools. The next time you reach for minimist or commander, ask yourself whether `parseArgs` already does what you need. Chances are, it does.
