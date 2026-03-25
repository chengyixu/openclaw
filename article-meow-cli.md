# meow: The Minimalist CLI Helper You Didn't Know You Needed

Every Node.js developer who has built a command-line tool has faced the same question: which argument parser should I use? The usual suspects -- commander, yargs, oclif -- show up in every "build a CLI" tutorial. They are powerful, flexible, and absolutely overkill for the tool you are about to build.

Enter **meow**. A tiny library by Sindre Sorhus that does exactly three things: parses your flags, generates a help screen, and gets out of your way. If you have ever spent more time configuring your argument parser than writing your actual tool, meow is the answer you have been looking for.

## The CLI Parser Landscape

Before we talk about meow, let us set the stage. The three dominant CLI parsers in the Node.js ecosystem each occupy a different niche.

**Commander** is the most popular. It provides a full declarative API for defining commands, subcommands, options, and arguments. It handles validation, generates help text, and supports plugin-like subcommand patterns. If you are building the next `git` or `docker`, commander is a reasonable choice.

**Yargs** takes configuration even further. It offers middleware, command modules, async handlers, completion scripts, and an entire DSL for describing complex argument relationships. It is a framework disguised as a parser.

**meow** sits at the opposite end of the spectrum. It gives you a parsed object of flags and positional arguments. It auto-generates `--help` and `--version`. That is the entire API. There are no subcommands, no middleware, no validation engine. And that is precisely the point.

## meow's Philosophy: Parse, Help, Done

The core idea behind meow is that most CLI tools are simple. They accept a handful of flags, maybe a filename or two as positional arguments, and do one thing. For these tools, a heavyweight parser adds complexity without adding value.

Here is what a meow-powered CLI looks like:

```js
import meow from 'meow';

const cli = meow(`
  Usage
    $ my-tool <input>

  Options
    --output, -o  Output directory
    --verbose     Show detailed logs

  Examples
    $ my-tool src/ --output dist/
`, {
  importMeta: import.meta,
  flags: {
    output: {
      type: 'string',
      shortFlag: 'o',
      default: './out'
    },
    verbose: {
      type: 'boolean',
      default: false
    }
  }
});

console.log(cli.input);  // ['src/']
console.log(cli.flags);  // { output: 'dist/', verbose: false }
```

That is the entire setup. No `.command()` chains. No `.option()` builders. No `.parse()` call at the end. You pass a help string, define your flags, and meow hands back a clean object. Your tool's logic starts on the next line.

When a user runs `my-tool --help`, meow prints your help text and exits. When they run `my-tool --version`, meow reads the version from your `package.json` and prints it. Zero configuration required for either behavior.

## Flag Parsing With Type Coercion

meow handles the tedious parts of flag parsing so you do not have to. When you declare a flag with `type: 'number'`, meow coerces the string value from argv into an actual number. The supported types are `string`, `boolean`, and `number`.

```js
flags: {
  port: {
    type: 'number',
    shortFlag: 'p',
    default: 3000
  },
  name: {
    type: 'string',
    isMultiple: true
  }
}
```

The `isMultiple` option lets a flag accept multiple values. Running `my-tool --name alice --name bob` produces `{ name: ['alice', 'bob'] }`. This covers the most common use case for repeated flags without needing any special configuration.

Default values work exactly as you would expect. If a flag is not provided, the default is used. If no default is specified, the flag is `undefined`. Simple, predictable, no surprises.

## TypeScript Support

meow ships with full TypeScript definitions out of the box. The flag configuration object is generic, which means the resulting `cli.flags` object is properly typed based on your declarations.

```ts
import meow from 'meow';

const cli = meow(`
  Usage
    $ my-tool <file>

  Options
    --count, -c  Number of iterations
    --dry-run    Show what would happen
`, {
  importMeta: import.meta,
  flags: {
    count: {
      type: 'number',
      shortFlag: 'c',
      default: 1
    },
    dryRun: {
      type: 'boolean',
      default: false
    }
  }
});

// cli.flags.count is typed as number
// cli.flags.dryRun is typed as boolean
// cli.flags.unknownFlag would be a type error
```

Notice that meow automatically converts kebab-case flags (`--dry-run`) to camelCase properties (`dryRun`) in the flags object. This matches JavaScript naming conventions and means you never have to write `flags['dry-run']` with bracket notation.

## When Minimalism Wins

meow excels in a specific category of tools: single-purpose utilities with a flat set of options. Think file converters, code formatters, linters, dev server wrappers, deployment scripts, and the hundreds of small tools that glue development workflows together.

Consider the typical npm tool. It takes an input path, an output path, maybe a `--watch` flag and a `--config` option. That is four flags. You do not need subcommands. You do not need middleware. You do not need argument validation beyond type coercion. meow handles this in about fifteen lines of code.

The minimalism also pays off in bundle size and dependency count. meow has a small footprint compared to commander or yargs, which matters when your tool is installed globally or used in CI pipelines where `npm install` time adds up.

More importantly, minimalism pays off in cognitive load. A new contributor opening your CLI's entry point sees the entire argument interface in one glance. There is no indirection, no plugin system to understand, no hidden behavior. The help text is a literal string sitting right there in the source.

## When to Graduate to Commander

meow is not the right tool for every job. Here are the clear signals that you have outgrown it:

**You need subcommands.** If your tool has distinct modes of operation like `my-tool init`, `my-tool build`, `my-tool deploy`, you need a command router. meow does not have one. Commander and yargs both handle subcommands natively.

**You need input validation.** meow coerces types but does not validate values. If you need to enforce that `--port` is between 1024 and 65535, or that `--format` is one of `json`, `csv`, or `xml`, you will write that validation yourself with meow. Commander offers `.choices()` and `.argParser()` for this. Yargs has `.choices()`, `.coerce()`, and a full validation pipeline.

**You need interactive prompts.** If your CLI needs to ask follow-up questions, you will pair meow with something like `inquirer` or `prompts`. Commander has some integration points for this. Neither parser truly solves interactive flows, but commander gives you more hooks.

**You need generated completions.** Yargs can generate bash and zsh completion scripts automatically. meow cannot. If tab completion matters for your tool's user experience, yargs has a clear advantage.

The honest answer for most developers is that the graduation point is around five to eight flags and the first time you think "this should be a subcommand." Below that threshold, meow keeps things clean. Above it, you are fighting against its minimalism.

## Getting Started

Install meow and set your package.json to use ES modules:

```bash
npm init -y
npm install meow
```

Set `"type": "module"` in your `package.json` (meow is ESM-only since v10), add a `"bin"` field pointing to your entry file, and start writing your tool. You will spend less time on argument parsing and more time on the thing your tool actually does.

That is the entire pitch. meow is not the most powerful CLI parser. It is the one that lets you ship a working tool in the time it takes to read the docs of the alternatives. For the vast majority of CLI utilities -- the small, sharp, single-purpose tools that make up the Node.js ecosystem -- that is exactly right.
