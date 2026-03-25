# TypeScript Patterns That Make CLI Tools Bulletproof

Building CLI tools in JavaScript is quick and dirty. Building CLI tools in TypeScript is quick and *clean* — if you know the right patterns. After shipping 43 npm CLI tools over the past year, I've distilled the TypeScript patterns that consistently prevent bugs, improve DX, and make maintenance painless.

This isn't a beginner's guide to TypeScript. This is a field manual for developers who build command-line tools and want the compiler to catch mistakes before users do.

## 1. Typed Command Handlers With Generics

Most CLI frameworks give you an `argv` object that's essentially `Record<string, any>`. That's where bugs start. Instead, define a generic command handler that ties options to their types at the point of registration.

**Before (untyped):**

```javascript
program.command('deploy')
  .option('--env', 'target environment')
  .option('--dry-run', 'skip actual deployment')
  .action((opts) => {
    // opts is `any` — no autocompletion, no safety
    if (opts.dryrun) { /* typo: should be dryRun */ }
  });
```

**After (typed):**

```typescript
interface CommandHandler<T extends Record<string, unknown>> {
  name: string;
  description: string;
  options: OptionDefinition<T>;
  execute: (args: T) => Promise<ExitCode>;
}

interface DeployOptions {
  env: 'staging' | 'production';
  dryRun: boolean;
  timeout: number;
}

const deployCommand: CommandHandler<DeployOptions> = {
  name: 'deploy',
  description: 'Deploy to target environment',
  options: {
    env: { type: 'string', choices: ['staging', 'production'], required: true },
    dryRun: { type: 'boolean', default: false },
    timeout: { type: 'number', default: 30000 },
  },
  execute: async (args) => {
    // args.env is 'staging' | 'production' — not string
    // args.dryRun is boolean — not any
    // Typos like args.dryrun are compile errors
    return ExitCode.Success;
  },
};
```

The generic parameter `T` flows through the entire command definition. The options definition must match `T`, and the execute function receives exactly `T`. If you add a field to the interface but forget to define it in options, TypeScript screams.

## 2. Discriminated Unions for CLI Options

CLI tools often have modes that require different options. A `build` command might need `--outDir` in production mode but `--watch` in development mode. Discriminated unions make impossible states unrepresentable.

```typescript
type CLIMode =
  | { mode: 'development'; watch: boolean; hmr: boolean }
  | { mode: 'production'; outDir: string; minify: boolean; sourcemap: boolean }
  | { mode: 'test'; coverage: boolean; grep?: string };

function handleBuild(options: CLIMode): void {
  switch (options.mode) {
    case 'development':
      // TypeScript knows: watch and hmr exist, outDir does NOT
      startDevServer({ watch: options.watch, hmr: options.hmr });
      break;
    case 'production':
      // TypeScript knows: outDir, minify, sourcemap exist
      runProductionBuild(options.outDir, options.minify);
      break;
    case 'test':
      // TypeScript knows: coverage exists, grep is optional
      runTests(options.coverage, options.grep);
      break;
    default:
      // Exhaustiveness check — if you add a mode, TypeScript forces you to handle it
      const _exhaustive: never = options;
      throw new Error(`Unknown mode: ${(_exhaustive as CLIMode).mode}`);
  }
}
```

The `never` trick at the bottom is essential. If someone adds a `'staging'` mode to the union but forgets the case, the code won't compile. In 43 tools, this single pattern has prevented more bugs than any other.

## 3. Zod Schemas for Argument Validation

TypeScript types vanish at runtime. Your CLI still receives raw strings from `process.argv`. Zod bridges the gap between compile-time types and runtime validation — and it *infers* TypeScript types from schemas, so you never define things twice.

```typescript
import { z } from 'zod';

const InitOptionsSchema = z.object({
  name: z.string().min(1).regex(/^[a-z0-9-]+$/, 'Package name must be lowercase alphanumeric with hyphens'),
  template: z.enum(['minimal', 'full', 'monorepo']).default('minimal'),
  packageManager: z.enum(['npm', 'yarn', 'pnpm']).default('npm'),
  git: z.boolean().default(true),
  license: z.string().default('MIT'),
  private: z.boolean().default(false),
});

// The type is inferred — no duplication
type InitOptions = z.infer<typeof InitOptionsSchema>;

function parseInitArgs(argv: string[]): InitOptions {
  const raw = minimist(argv);
  const result = InitOptionsSchema.safeParse(raw);

  if (!result.success) {
    const errors = result.error.issues
      .map((i) => `  --${i.path.join('.')}: ${i.message}`)
      .join('\n');
    console.error(`Invalid arguments:\n${errors}`);
    process.exit(1);
  }

  return result.data; // Fully typed, validated, with defaults applied
}
```

The key insight: `z.infer<typeof Schema>` means you define the shape once. The schema validates at runtime, and TypeScript checks at compile time. When you add a new option to the schema, the inferred type updates automatically. Every consumer of `InitOptions` immediately sees the new field.

## 4. Type-Safe Config Loading With Inference

CLI tools almost always load config files — `tool.config.js`, `.toolrc.json`, `package.json#tool`. The config shape should be typed, validated, and merged with defaults without losing type information.

```typescript
interface ConfigDefinition<T> {
  defaults: T;
  schema: z.ZodType<T>;
  files: string[];
}

async function loadConfig<T>(definition: ConfigDefinition<T>): Promise<T> {
  const { defaults, schema, files } = definition;

  for (const file of files) {
    const resolved = path.resolve(process.cwd(), file);
    if (!fs.existsSync(resolved)) continue;

    const raw = file.endsWith('.json')
      ? JSON.parse(await fs.promises.readFile(resolved, 'utf-8'))
      : (await import(resolved)).default;

    const merged = { ...defaults, ...raw };
    const result = schema.safeParse(merged);

    if (result.success) {
      return result.data; // Return type is T, not unknown
    }

    console.warn(`Invalid config in ${file}: ${result.error.message}`);
  }

  return defaults; // Also typed as T
}

// Usage
const config = await loadConfig({
  defaults: { outDir: './dist', verbose: false, concurrency: 4 },
  schema: AppConfigSchema,
  files: ['tool.config.json', 'tool.config.js', 'package.json'],
});
// config is fully typed — config.outDir is string, config.verbose is boolean
```

The generic `T` is inferred from the `defaults` object. No need to specify it explicitly. The return type is always `T`, so downstream code gets full autocompletion.

## 5. Builder Pattern for CLI Command Registration

When your CLI grows beyond five commands, registration becomes a mess of chained method calls. The builder pattern with generics creates a fluent API that accumulates type information as you build.

```typescript
class CLIBuilder<TCommands extends Record<string, CommandHandler<any>> = {}> {
  private commands: TCommands;

  constructor(commands: TCommands = {} as TCommands) {
    this.commands = commands;
  }

  command<TName extends string, TOpts extends Record<string, unknown>>(
    name: TName,
    handler: CommandHandler<TOpts>
  ): CLIBuilder<TCommands & Record<TName, CommandHandler<TOpts>>> {
    return new CLIBuilder({
      ...this.commands,
      [name]: handler,
    } as TCommands & Record<TName, CommandHandler<TOpts>>);
  }

  build(): CLI<TCommands> {
    return new CLI(this.commands);
  }
}

// Usage — each .command() call adds to the type
const cli = new CLIBuilder()
  .command('init', initHandler)       // type now includes 'init'
  .command('build', buildHandler)     // type now includes 'init' | 'build'
  .command('deploy', deployHandler)   // type now includes all three
  .build();

// cli.execute('inti') would be a type error — 'inti' is not in the union
```

Each call to `.command()` returns a new `CLIBuilder` with an expanded type parameter. The final `.build()` produces a `CLI` object that knows exactly which commands exist. Passing a misspelled command name to `execute` is a compile error.

## 6. Result Types Instead of Try/Catch

`try/catch` in CLI tools is problematic. Errors get swallowed, error types are `unknown`, and control flow becomes spaghetti. The Result pattern borrowed from Rust makes error handling explicit and typed.

```typescript
type Result<T, E = Error> =
  | { ok: true; value: T }
  | { ok: false; error: E };

function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

function err<E>(error: E): Result<never, E> {
  return { ok: false, error };
}

// Specific error types for CLI operations
type FileError =
  | { kind: 'not_found'; path: string }
  | { kind: 'permission_denied'; path: string }
  | { kind: 'parse_error'; path: string; line: number; message: string };

async function readConfigFile(path: string): Promise<Result<Config, FileError>> {
  if (!fs.existsSync(path)) {
    return err({ kind: 'not_found', path });
  }

  try {
    const content = await fs.promises.readFile(path, 'utf-8');
    const parsed = JSON.parse(content);
    return ok(parsed as Config);
  } catch (e) {
    return err({
      kind: 'parse_error',
      path,
      line: 0,
      message: e instanceof Error ? e.message : 'Unknown parse error',
    });
  }
}

// Usage — you MUST handle both cases
const result = await readConfigFile('./config.json');
if (!result.ok) {
  switch (result.error.kind) {
    case 'not_found':
      console.error(`Config file not found: ${result.error.path}`);
      break;
    case 'permission_denied':
      console.error(`Cannot read: ${result.error.path}`);
      break;
    case 'parse_error':
      console.error(`Syntax error in ${result.error.path}: ${result.error.message}`);
      break;
  }
  process.exit(1);
}
// After the check, result.value is Config — fully narrowed
const config = result.value;
```

The beauty is that TypeScript forces you to check `result.ok` before accessing `result.value`. You cannot forget to handle errors. And because the error type is a discriminated union, you get exhaustive checking on error kinds too.

## 7. Branded Types for File Paths and URLs

A string is a string is a string — unless you brand it. File paths and URLs are semantically different from arbitrary strings, and mixing them up causes bugs that are invisible until runtime.

```typescript
type Brand<T, B extends string> = T & { readonly __brand: B };

type FilePath = Brand<string, 'FilePath'>;
type DirPath = Brand<string, 'DirPath'>;
type URL = Brand<string, 'URL'>;
type GitRef = Brand<string, 'GitRef'>;

// Constructor functions that validate
function toFilePath(raw: string): FilePath {
  const resolved = path.resolve(raw);
  if (!fs.existsSync(resolved)) {
    throw new Error(`File not found: ${resolved}`);
  }
  return resolved as FilePath;
}

function toDirPath(raw: string): DirPath {
  const resolved = path.resolve(raw);
  if (!fs.statSync(resolved).isDirectory()) {
    throw new Error(`Not a directory: ${resolved}`);
  }
  return resolved as DirPath;
}

// Functions that require specific brands
function copyFile(source: FilePath, destDir: DirPath): FilePath {
  // Can't accidentally pass a URL or dir where a file is expected
  const dest = path.join(destDir, path.basename(source));
  fs.copyFileSync(source, dest);
  return dest as FilePath;
}

// This is a compile error:
// copyFile('/some/dir' as DirPath, '/some/file' as FilePath);
//                       ^^^^^^^^ Type 'DirPath' is not assignable to 'FilePath'
```

Branded types cost zero at runtime (the `__brand` property is phantom — it never exists on the actual value). But at compile time, they prevent an entire class of "wrong string in wrong place" bugs.

## 8. Template Literal Types for CLI Flag Strings

TypeScript's template literal types can validate flag string formats at compile time. This is especially useful when your CLI generates flags for child processes.

```typescript
type FlagName = `--${string}`;
type ShortFlag = `-${Lowercase<string>}`;
type EnvVar = `${Uppercase<string>}_${Uppercase<string>}`;

type FlagPair = `${FlagName}=${string}`;

function addFlag(flags: FlagPair[]): string[] {
  return flags;
}

// Valid
addFlag(['--output=json', '--verbose=true']);

// Type error: '---bad' doesn't match the pattern
// addFlag(['---bad=value']);

// More advanced: type-safe environment variable mapping
type CLIFlagToEnv<T extends string> =
  T extends `--${infer Name}`
    ? `CLI_${Uppercase<Name>}`
    : never;

// CLIFlagToEnv<'--output'> = 'CLI_OUTPUT'
// CLIFlagToEnv<'--dry-run'> = 'CLI_DRY-RUN'

function flagToEnv<T extends FlagName>(flag: T): CLIFlagToEnv<T> {
  const name = flag.slice(2).toUpperCase();
  return `CLI_${name}` as CLIFlagToEnv<T>;
}

const envName = flagToEnv('--output'); // type is 'CLI_OUTPUT'
```

Template literal types shine when your CLI wraps other CLIs or generates shell scripts. The compiler verifies that flag strings conform to expected patterns, catching typos that would otherwise surface only in production.

## 9. Mapped Types for Option Defaults

When defining CLI options, you often need a "defaults" object that mirrors the option interface but makes every property required and provides initial values. Mapped types automate this.

```typescript
interface CLIOptions {
  output?: string;
  format?: 'json' | 'table' | 'csv';
  verbose?: boolean;
  limit?: number;
  color?: boolean;
}

// Automatically derive a defaults type where all optional fields become required
type Defaults<T> = {
  [K in keyof Required<T>]: NonNullable<T[K]>;
};

const defaults: Defaults<CLIOptions> = {
  output: './output',
  format: 'table',
  verbose: false,
  limit: 100,
  color: true,
  // If you forget a field, TypeScript catches it
  // If you add a field to CLIOptions, you must add it here
};

// Merge user input with defaults, preserving types
function mergeWithDefaults<T>(
  input: Partial<T>,
  defaults: Defaults<T>
): Required<T> {
  return { ...defaults, ...input } as Required<T>;
}

const finalOptions = mergeWithDefaults(
  { format: 'json', verbose: true },
  defaults,
);
// finalOptions.format is 'json' | 'table' | 'csv', not string
// finalOptions.output is string — guaranteed to exist
```

The `Defaults<T>` mapped type walks every key in `T`, makes it required, and strips `null | undefined`. When someone adds a new option to `CLIOptions`, TypeScript immediately flags the missing default.

## 10. Conditional Types for Output Format Selection

Many CLI tools support multiple output formats — JSON for piping, tables for humans, CSV for spreadsheets. Conditional types let you type the return value based on the format flag.

```typescript
type OutputFormat = 'json' | 'table' | 'csv';

interface TableOutput {
  headers: string[];
  rows: string[][];
}

type FormatResult<F extends OutputFormat> =
  F extends 'json' ? object[]
  : F extends 'table' ? TableOutput
  : F extends 'csv' ? string
  : never;

function formatOutput<F extends OutputFormat>(
  data: Record<string, unknown>[],
  format: F
): FormatResult<F> {
  switch (format) {
    case 'json':
      return data as FormatResult<F>;
    case 'table':
      return {
        headers: Object.keys(data[0] ?? {}),
        rows: data.map((row) => Object.values(row).map(String)),
      } as FormatResult<F>;
    case 'csv':
      const headers = Object.keys(data[0] ?? {}).join(',');
      const rows = data.map((row) => Object.values(row).join(','));
      return [headers, ...rows].join('\n') as FormatResult<F>;
    default:
      throw new Error(`Unknown format: ${format}`);
  }
}

// The return type changes based on the format argument
const jsonResult = formatOutput(data, 'json');   // object[]
const tableResult = formatOutput(data, 'table'); // TableOutput
const csvResult = formatOutput(data, 'csv');     // string
```

This pattern eliminates the need for type assertions at call sites. The compiler knows that if you pass `'json'`, you get back `object[]`. If you pass `'table'`, you get a `TableOutput`. No guessing, no casting.

## 11. Putting It All Together: A Real CLI Tool Skeleton

Here's how these patterns compose in practice. This is the actual skeleton we use across our 43 tools:

```typescript
import { z } from 'zod';

// Branded types
type FilePath = string & { readonly __brand: 'FilePath' };
type ExitCode = 0 | 1 | 2;

// Result type
type Result<T, E = Error> =
  | { ok: true; value: T }
  | { ok: false; error: E };

// Zod schema — single source of truth
const OptionsSchema = z.object({
  input: z.string().min(1),
  output: z.string().default('./out'),
  format: z.enum(['json', 'table', 'csv']).default('json'),
  verbose: z.boolean().default(false),
  concurrency: z.number().int().min(1).max(32).default(4),
});

type Options = z.infer<typeof OptionsSchema>;

// Command handler using generics
const command: CommandHandler<Options> = {
  name: 'process',
  description: 'Process input files',
  options: OptionsSchema,
  async execute(args): Promise<ExitCode> {
    // Validate input path with branded type
    const inputPath = toFilePath(args.input);

    // Use Result type for operations that can fail
    const data = await readData(inputPath);
    if (!data.ok) {
      logError(data.error);
      return 1;
    }

    // Conditional type based on format
    const output = formatOutput(data.value, args.format);

    // Write with branded type safety
    const outPath = toFilePath(args.output);
    await writeOutput(outPath, output);

    return 0;
  },
};

// Register with builder pattern
const cli = new CLIBuilder()
  .command('process', command)
  .build();

// Run
const code = await cli.run(process.argv.slice(2));
process.exit(code);
```

Every pattern reinforces the others. Zod validates at runtime what TypeScript checks at compile time. Branded types prevent path confusion. Result types make errors visible. The builder pattern ensures commands are registered correctly. Conditional types make output formatting type-safe.

## 12. Before and After: The Full Picture

Let's look at a realistic before-and-after to see the cumulative impact.

**Before — a typical untyped CLI handler:**

```javascript
async function handleFetch(args) {
  const url = args.url || args._[0];
  const output = args.o || args.output || './data.json';
  const format = args.format || 'json';
  const retries = parseInt(args.retries) || 3;

  try {
    const res = await fetch(url);
    const data = await res.json();

    if (format === 'csv') {
      fs.writeFileSync(output, toCSV(data));
    } else if (format === 'json') {
      fs.writeFileSync(output, JSON.stringify(data));
    } else if (format === 'tabel') {  // typo — never caught
      console.table(data);
    }
  } catch (e) {
    console.log('Error:', e.message);  // console.log, not .error
    // forgot to set exit code
  }
}
```

Bugs in this code: misspelled format `'tabel'`, `console.log` instead of `console.error`, missing exit code on error, `parseInt` without validation, no URL validation, output path could be a directory.

**After — with all patterns applied:**

```typescript
const FetchOptionsSchema = z.object({
  url: z.string().url(),
  output: z.string().default('./data.json'),
  format: z.enum(['json', 'csv', 'table']).default('json'),
  retries: z.number().int().min(0).max(10).default(3),
});

type FetchOptions = z.infer<typeof FetchOptionsSchema>;

type FetchError =
  | { kind: 'network'; url: string; status: number }
  | { kind: 'parse'; message: string }
  | { kind: 'io'; path: string; message: string };

async function handleFetch(args: FetchOptions): Promise<Result<void, FetchError>> {
  const response = await safeFetch(args.url, args.retries);
  if (!response.ok) return response;

  const output = formatOutput(response.value, args.format);
  // args.format is 'json' | 'csv' | 'table' — typo 'tabel' is impossible

  const filePath = toFilePath(args.output);
  const writeResult = await safeWrite(filePath, output);
  if (!writeResult.ok) return writeResult;

  return ok(undefined);
}
```

The typed version is shorter, clearer, and the compiler catches every bug from the original. The Zod schema validates the URL format. The enum prevents format typos. The Result type forces error handling. The branded type validates the output path. There's nowhere for bugs to hide.

## Conclusion

These ten patterns aren't theoretical — they're battle-tested across 43 CLI tools handling everything from web scraping to code generation. The upfront investment in types pays back exponentially: fewer runtime crashes, better error messages for users, and codebases that are actually pleasant to maintain six months later.

The core insight is that TypeScript's type system is expressive enough to model CLI domain concepts precisely. File paths aren't strings. Exit codes aren't numbers. Command options aren't `any`. When your types reflect your domain, the compiler becomes your most reliable tester.

Start with Result types and Zod schemas — they deliver the most impact for the least effort. Then layer in branded types and discriminated unions as your tool grows. By the time you need the builder pattern and conditional types, you'll wonder how you ever shipped CLI tools without them.
