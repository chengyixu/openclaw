# Type-Safe CLI Arguments with Zod: Beyond Commander.js

If you build CLI tools in TypeScript, you already know Commander.js, yargs, or meow handle argument parsing. But there is a gap none of them close: **runtime validation**. TypeScript types evaporate at compile time. Your CLI still receives raw strings from the shell, and a single malformed `--port` value can crash your tool three layers deep with an unhelpful stack trace.

Zod fills that gap. It lets you declare schemas that validate, coerce, and transform CLI input at runtime — producing clean, typed objects or clear error messages. This article shows you how to wire Zod into a Commander-based CLI so every argument is validated before your business logic ever sees it.

## Why TypeScript Types Aren't Enough

Consider a typical Commander setup:

```typescript
import { Command } from 'commander';

const program = new Command();
program
  .option('-p, --port <number>', 'server port')
  .option('-r, --retries <number>', 'retry count')
  .parse();

const opts = program.opts();
console.log(opts.port + 1); // "80011" — string concatenation, not addition
```

Commander gives you `opts.port` as a `string`. TypeScript can annotate it however you like, but the shell passed `"8001"` and that is what you get. You can add `.argParser(parseInt)` to individual options, but that scatters validation logic across your command definitions and gives you no structured error handling.

The real problems show up fast:

- **No range checking.** `--port 99999` parses fine but is not a valid port.
- **No interdependency checks.** If `--tls` is set, `--cert` should be required.
- **No consistent error formatting.** Each option needs its own ad-hoc validation.
- **No config file merging.** When you load a JSON config, you need to validate that too — ideally with the same schema.

Zod solves all of these with a single schema definition.

## Defining a CLI Schema with Zod

Install Zod alongside Commander:

```bash
npm install zod commander
```

Define your CLI options as a Zod schema:

```typescript
import { z } from 'zod';

const CliSchema = z.object({
  port: z.coerce.number().int().min(1).max(65535).default(3000),
  host: z.string().default('localhost'),
  retries: z.coerce.number().int().min(0).max(10).default(3),
  verbose: z.boolean().default(false),
  output: z.enum(['json', 'table', 'csv']).default('table'),
  timeout: z.coerce.number().positive().default(30),
  config: z.string().optional(),
});

type CliOptions = z.infer<typeof CliSchema>;
```

A few things to notice. `z.coerce.number()` converts the string `"8001"` into the number `8001` before validation — no manual `parseInt` needed. The `.min()` and `.max()` constraints catch invalid ranges. And `z.infer` gives you a clean TypeScript type derived from the schema, so you never define types separately.

## Custom Error Messages for Humans

Zod's default errors are developer-friendly but not user-friendly. A CLI user who types `--port abc` should see something like `Error: --port must be a valid number`, not a JSON blob. You can customize messages at every level:

```typescript
const CliSchema = z.object({
  port: z.coerce
    .number({ invalid_type_error: '--port must be a valid number' })
    .int({ message: '--port must be a whole number' })
    .min(1, '--port must be at least 1')
    .max(65535, '--port must be at most 65535')
    .default(3000),

  output: z
    .enum(['json', 'table', 'csv'], {
      errorMap: () => ({
        message: '--output must be one of: json, table, csv',
      }),
    })
    .default('table'),
});
```

Then format errors for the terminal:

```typescript
function validateOptions(raw: Record<string, unknown>): CliOptions {
  const result = CliSchema.safeParse(raw);

  if (!result.success) {
    const messages = result.error.issues.map((issue) => {
      const path = issue.path.join('.');
      return `  ${path}: ${issue.message}`;
    });
    console.error('Invalid options:\n' + messages.join('\n'));
    process.exit(1);
  }

  return result.data;
}
```

Now `myctl --port abc --output yaml` produces:

```
Invalid options:
  port: --port must be a valid number
  output: --output must be one of: json, table, csv
```

All errors at once, not one at a time. That matters when your CLI has a dozen flags.

## Coercion: Strings to Real Types

The shell passes everything as strings. Zod's coercion layer handles the conversions you would otherwise write by hand:

```typescript
const schema = z.object({
  // String → Number
  port: z.coerce.number(),

  // String → Boolean (handles "true", "false", "1", "0")
  verbose: z.preprocess(
    (val) => {
      if (typeof val === 'string') {
        if (val === 'true' || val === '1') return true;
        if (val === 'false' || val === '0') return false;
      }
      return val;
    },
    z.boolean().default(false)
  ),

  // String → Date
  since: z.coerce.date().optional(),

  // String → Array (comma-separated)
  tags: z.preprocess(
    (val) => (typeof val === 'string' ? val.split(',').map((s) => s.trim()) : val),
    z.array(z.string()).default([])
  ),
});
```

The `z.preprocess` function runs arbitrary transforms before validation, so you can handle patterns like comma-separated lists or custom boolean strings that `z.coerce` does not cover out of the box.

## Default Values and Optional Flags

Zod's `.default()` and `.optional()` map directly to CLI conventions:

```typescript
const CliSchema = z.object({
  // Required — user must provide it
  input: z.string({ required_error: '--input is required' }),

  // Optional — absent means undefined
  output: z.string().optional(),

  // Optional with default — absent means the default value
  format: z.enum(['json', 'yaml', 'toml']).default('json'),

  // Optional with computed default
  logFile: z
    .string()
    .default(() => `./logs/${new Date().toISOString().split('T')[0]}.log`),
});
```

When you call `CliSchema.parse({input: "data.csv"})`, you get back a fully populated object where `format` is `"json"` and `logFile` is today's dated path. No undefined checks downstream.

## Environment Variable Fallbacks

CLI tools commonly fall back to environment variables. Zod handles this cleanly with a pre-processing step:

```typescript
function withEnvDefaults(raw: Record<string, unknown>): Record<string, unknown> {
  return {
    port: process.env.APP_PORT,
    host: process.env.APP_HOST,
    apiKey: process.env.APP_API_KEY,
    ...raw, // CLI args override env vars
  };
}

const CliSchema = z.object({
  port: z.coerce.number().default(3000),
  host: z.string().default('localhost'),
  apiKey: z
    .string({ required_error: 'API key required: set --api-key or APP_API_KEY' })
    .min(1),
});

// Usage
const validated = CliSchema.parse(withEnvDefaults(program.opts()));
```

The spread order matters: CLI arguments override environment variables, which override schema defaults. This is the standard precedence chain (CLI > env > config file > defaults) and Zod makes it trivial.

## Config File + CLI Args: Merged and Validated

Most serious CLI tools support a config file. The challenge is merging config-file values with CLI arguments and validating the combined result. Zod handles this with a single schema:

```typescript
import { readFileSync, existsSync } from 'fs';

function loadConfig(configPath?: string): Record<string, unknown> {
  const paths = [
    configPath,
    './myctl.config.json',
    `${process.env.HOME}/.myctlrc.json`,
  ].filter(Boolean) as string[];

  for (const p of paths) {
    if (existsSync(p)) {
      try {
        return JSON.parse(readFileSync(p, 'utf-8'));
      } catch {
        console.error(`Warning: invalid config at ${p}, skipping`);
      }
    }
  }
  return {};
}

function resolveOptions(cliOpts: Record<string, unknown>): CliOptions {
  const fileConfig = loadConfig(cliOpts.config as string | undefined);
  const envDefaults = {
    port: process.env.MYCTL_PORT,
    host: process.env.MYCTL_HOST,
  };

  // Precedence: CLI > env > config file
  const merged = { ...envDefaults, ...fileConfig, ...cliOpts };

  // Strip undefined values so Zod defaults apply
  const cleaned = Object.fromEntries(
    Object.entries(merged).filter(([, v]) => v !== undefined)
  );

  return validateOptions(cleaned);
}
```

One schema validates input from three sources. If someone puts `"port": "banana"` in their config file, they get the same clear error as if they typed `--port banana`.

## Complete Example: Validated CLI with Zod + Commander

Here is a full working CLI that ties everything together:

```typescript
#!/usr/bin/env node
import { Command } from 'commander';
import { z } from 'zod';
import { readFileSync, existsSync } from 'fs';

// --- Schema ---
const CliSchema = z.object({
  port: z.coerce
    .number({ invalid_type_error: '--port must be a number' })
    .int()
    .min(1, '--port must be >= 1')
    .max(65535, '--port must be <= 65535')
    .default(3000),
  host: z.string().default('0.0.0.0'),
  retries: z.coerce.number().int().min(0).max(20).default(3),
  output: z.enum(['json', 'table', 'csv']).default('table'),
  verbose: z.boolean().default(false),
  config: z.string().optional(),
});

type CliOptions = z.infer<typeof CliSchema>;

// --- Validation ---
function validate(raw: Record<string, unknown>): CliOptions {
  const result = CliSchema.safeParse(raw);
  if (!result.success) {
    const lines = result.error.issues.map(
      (i) => `  --${i.path.join('.')}: ${i.message}`
    );
    console.error(`Error:\n${lines.join('\n')}`);
    process.exit(1);
  }
  return result.data;
}

// --- Config loading ---
function loadFileConfig(path?: string): Record<string, unknown> {
  const candidates = [path, './serve.config.json'].filter(Boolean) as string[];
  for (const c of candidates) {
    if (existsSync(c)) {
      try { return JSON.parse(readFileSync(c, 'utf-8')); }
      catch { console.error(`Warning: bad config at ${c}`); }
    }
  }
  return {};
}

// --- Commander ---
const program = new Command()
  .name('serve')
  .description('Start a server with validated options')
  .option('-p, --port <number>', 'port to listen on')
  .option('-H, --host <string>', 'host to bind to')
  .option('-r, --retries <number>', 'connection retries')
  .option('-o, --output <format>', 'output format: json, table, csv')
  .option('-v, --verbose', 'enable verbose logging')
  .option('-c, --config <path>', 'path to config file')
  .parse();

const cliOpts = program.opts();
const fileConfig = loadFileConfig(cliOpts.config);
const envDefaults = {
  port: process.env.SERVE_PORT,
  host: process.env.SERVE_HOST,
};

// Merge: CLI > file > env > schema defaults
const merged = Object.fromEntries(
  Object.entries({ ...envDefaults, ...fileConfig, ...cliOpts })
    .filter(([, v]) => v !== undefined)
);

const options = validate(merged);

// --- Application logic (fully typed, fully validated) ---
if (options.verbose) {
  console.log('Resolved config:', options);
}
console.log(`Listening on ${options.host}:${options.port}`);
console.log(`Output format: ${options.output}, retries: ${options.retries}`);
```

Running it with bad input:

```bash
$ serve --port abc --output yaml --retries -5
Error:
  --port: --port must be a number
  --output: Invalid enum value. Expected 'json' | 'table' | 'csv', received 'yaml'
  --retries: Number must be greater than or equal to 0
```

Running it with good input:

```bash
$ serve --port 8080 --verbose
Resolved config: { port: 8080, host: '0.0.0.0', retries: 3, output: 'table', verbose: true }
Listening on 0.0.0.0:8080
Output format: table, retries: 3
```

## When to Reach for This Pattern

Not every three-flag script needs Zod. But the moment your CLI has more than five or six options, accepts config files, reads environment variables, or is distributed to users who will definitely pass `--port NaN`, this pattern pays for itself immediately. You write the schema once and get validation, coercion, defaults, TypeScript types, and user-facing error messages from the same source of truth.

Zod also plays well with other parsers. If you prefer yargs or clipanion over Commander, the schema layer is identical — you just feed the parsed object into `CliSchema.parse()` instead of writing ad-hoc checks.

The key insight: **argument parsing and argument validation are separate concerns.** Commander is excellent at parsing. Zod is excellent at validation. Use both.
