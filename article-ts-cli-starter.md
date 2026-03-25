# The Ultimate TypeScript CLI Starter: From Zero to npm in 10 Minutes

Command-line tools remain one of the most satisfying things a developer can build. They solve real problems, ship fast, and — when done right — earn the kind of loyalty that GUI apps rarely inspire. But most CLI tutorials leave you with a fragile JavaScript file and a prayer. This guide takes a different approach: we'll build a production-grade TypeScript CLI from scratch, covering every decision you need to make along the way.

This isn't theoretical. Over the past year, I've published over 30 npm CLI tools — from screenshot utilities to bounty scanners to README generators. Every lesson here comes from shipping real code to real users.

## Why TypeScript for CLI Tools?

JavaScript works fine for quick scripts. But the moment your CLI grows past a single file, you'll hit problems that TypeScript prevents entirely.

**Type safety catches flag mismatches early.** When your `--output` flag expects a string but receives a boolean, TypeScript tells you at compile time — not when a user files an angry issue at 2 AM.

**Refactoring is painless.** Renaming a command option? Your editor highlights every place it's referenced. In plain JavaScript, you're grepping and hoping.

**Better developer experience.** Autocompletion, inline documentation, and interface definitions make it trivial for contributors to understand your codebase. This matters more than you think for open-source CLI tools.

**The build step is worth it.** Yes, TypeScript adds a compilation step. But that step also gives you the chance to target specific Node versions, tree-shake unused code, and catch errors before they reach users. The tradeoff is overwhelmingly positive.

## Project Setup: The Minimal Viable CLI

Let's build a real CLI tool called `quickstarter` — a project scaffolding utility. Start by creating the project directory and initializing it:

```bash
mkdir quickstarter && cd quickstarter
npm init -y
```

### Installing Dependencies

You need exactly three production dependencies and a handful of dev dependencies:

```bash
# Production deps
npm install commander chalk ora

# Dev deps
npm install -D typescript @types/node ts-node
```

Here's what each one does:

- **commander** — The gold standard for argument parsing. Handles commands, options, flags, help text, and version output with minimal boilerplate.
- **chalk** — Terminal string styling. Makes your output readable with colors and formatting.
- **ora** — Elegant terminal spinners. Essential for any operation that takes more than a fraction of a second.

### The tsconfig.json

Create a `tsconfig.json` that targets a reasonable Node version and outputs clean CommonJS:

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "commonjs",
    "lib": ["ES2020"],
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist"]
}
```

A few key decisions here:

- **`target: "ES2020"`** gives you optional chaining, nullish coalescing, and `Promise.allSettled` without polyfills. Node 14+ supports all of it.
- **`module: "commonjs"`** ensures maximum compatibility. ESM support in Node is better than it used to be, but CommonJS still causes fewer headaches for CLI distribution.
- **`declaration: true`** generates `.d.ts` files so other TypeScript projects can import your tool programmatically.
- **`strict: true`** is non-negotiable. If you're using TypeScript without strict mode, you're getting maybe 40% of the benefit.

### The package.json Configuration

Update your `package.json` with the fields that matter for CLI tools:

```json
{
  "name": "quickstarter",
  "version": "1.0.0",
  "description": "Scaffold new projects in seconds",
  "main": "dist/index.js",
  "types": "dist/index.d.ts",
  "bin": {
    "quickstarter": "./dist/index.js"
  },
  "scripts": {
    "build": "tsc",
    "dev": "ts-node src/index.ts",
    "prepublishOnly": "npm run build",
    "start": "node dist/index.js"
  },
  "files": [
    "dist/**/*"
  ],
  "engines": {
    "node": ">=14.0.0"
  },
  "keywords": ["cli", "scaffold", "typescript", "starter"],
  "license": "MIT"
}
```

The **`bin`** field is what makes your package a CLI tool. When someone runs `npm install -g quickstarter`, npm creates a symlink from `quickstarter` to `./dist/index.js`. The **`files`** array ensures you only publish the compiled output — not your source TypeScript, tests, or config files.

The **`prepublishOnly`** script guarantees that `npm publish` always ships freshly compiled code. Never publish stale builds.

## Writing the CLI Entry Point

Create `src/index.ts` — the heart of your tool:

```typescript
#!/usr/bin/env node

import { Command } from "commander";
import chalk from "chalk";
import ora from "ora";
import { readFileSync } from "fs";
import { join } from "path";

// Read version from package.json
const pkg = JSON.parse(
  readFileSync(join(__dirname, "..", "package.json"), "utf-8")
);

const program = new Command();

program
  .name("quickstarter")
  .description("Scaffold new projects in seconds")
  .version(pkg.version, "-v, --version");

program
  .command("create <project-name>")
  .description("Create a new project")
  .option("-t, --template <template>", "Template to use", "default")
  .option("--no-git", "Skip git initialization")
  .option("--json", "Output results as JSON")
  .action(async (projectName: string, options) => {
    if (options.json) {
      // JSON mode: no spinners, no colors, just data
      try {
        const result = await createProject(projectName, options);
        console.log(JSON.stringify(result, null, 2));
      } catch (err) {
        console.error(
          JSON.stringify({ error: (err as Error).message }, null, 2)
        );
        process.exit(1);
      }
      return;
    }

    // Interactive mode: spinners and colors
    const spinner = ora(`Creating project ${chalk.cyan(projectName)}`).start();

    try {
      const result = await createProject(projectName, options);
      spinner.succeed(
        chalk.green(`Project ${chalk.bold(projectName)} created!`)
      );
      console.log(
        chalk.dim(`  cd ${projectName} && npm install`)
      );
    } catch (err) {
      spinner.fail(chalk.red((err as Error).message));
      process.exit(1);
    }
  });

program.parse();
```

### The Shebang Line

That `#!/usr/bin/env node` at the top is critical. Without it, the operating system doesn't know to execute your file with Node.js. It must be the very first line — no blank lines above it, no BOM characters. After compilation, TypeScript preserves it in the output.

On Unix systems, you also need the file to be executable:

```bash
chmod +x dist/index.js
```

Add this to your build script to automate it:

```json
"scripts": {
  "build": "tsc && chmod +x dist/index.js"
}
```

## Adding --help, --version, and --json Flags

Commander gives you `--help` and `--version` for free once you call `.version()` and `.description()`. But `--json` output is something you must implement yourself — and you should implement it for every CLI tool you build.

Here's why: your CLI will eventually be used in scripts, pipelines, and CI environments. Humans read colored text; machines read JSON. Supporting both makes your tool dramatically more useful.

The pattern is straightforward:

```typescript
interface CLIResult {
  success: boolean;
  data?: Record<string, unknown>;
  error?: string;
}

function output(result: CLIResult, jsonMode: boolean): void {
  if (jsonMode) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  if (result.success) {
    console.log(chalk.green("Done!"), result.data);
  } else {
    console.error(chalk.red("Error:"), result.error);
  }
}
```

Define a consistent output interface, then let the flag toggle between human and machine formatting. Every command in your CLI should respect this flag.

## Error Handling Patterns for CLIs

CLI error handling is different from library error handling. In a library, you throw and let the consumer decide. In a CLI, you are the consumer — and your user is a human staring at a terminal.

### Pattern 1: Wrap Everything in a Top-Level Handler

```typescript
async function main(): Promise<void> {
  try {
    program.parse();
  } catch (err) {
    if (err instanceof InvalidArgumentError) {
      console.error(chalk.red(`Invalid argument: ${err.message}`));
      console.error(chalk.dim("Run with --help for usage information."));
      process.exit(1);
    }

    // Unexpected errors: show stack trace in debug mode
    if (process.env.DEBUG) {
      console.error(err);
    } else {
      console.error(
        chalk.red("An unexpected error occurred."),
        chalk.dim("Run with DEBUG=1 for details.")
      );
    }
    process.exit(1);
  }
}

main();
```

### Pattern 2: Use Distinct Exit Codes

Different exit codes help scripts react to different failure modes:

```typescript
enum ExitCode {
  Success = 0,
  InvalidArgs = 1,
  NetworkError = 2,
  FileSystemError = 3,
  AuthError = 4,
}
```

### Pattern 3: Handle Signals Gracefully

Users press Ctrl+C. Handle it cleanly:

```typescript
process.on("SIGINT", () => {
  console.log(chalk.yellow("\nOperation cancelled."));
  // Clean up temp files, close connections
  process.exit(130);
});

process.on("SIGTERM", () => {
  process.exit(143);
});
```

### Pattern 4: Validate Early, Fail Fast

Check preconditions before doing any real work:

```typescript
function validateEnvironment(): void {
  if (!process.env.API_KEY) {
    console.error(chalk.red("Missing API_KEY environment variable."));
    console.error(
      chalk.dim("Set it with: export API_KEY=your-key-here")
    );
    process.exit(1);
  }

  const nodeVersion = parseInt(process.version.slice(1), 10);
  if (nodeVersion < 14) {
    console.error(
      chalk.red(`Node.js 14+ required. You have ${process.version}.`)
    );
    process.exit(1);
  }
}
```

## Building and Testing Locally

### The npm link Workflow

`npm link` creates a global symlink to your in-development package. This lets you test your CLI exactly as users will experience it:

```bash
# In your project directory
npm run build
npm link

# Now you can run your CLI from anywhere
quickstarter create my-app --template react

# When you're done testing
npm unlink -g quickstarter
```

During active development, you'll want a faster feedback loop. Use `ts-node` for that:

```bash
npx ts-node src/index.ts create my-app --template react
```

Or add a dev script to your `package.json`:

```json
"scripts": {
  "dev": "ts-node src/index.ts"
}
```

Then run `npm run dev -- create my-app --template react`. The `--` separator passes arguments through to your script rather than to npm.

### Writing Tests for CLI Tools

CLI tests should test the actual command output, not internal functions. Use `execa` or Node's built-in `child_process`:

```typescript
import { execSync } from "child_process";

describe("quickstarter CLI", () => {
  it("shows help text", () => {
    const output = execSync("node dist/index.js --help").toString();
    expect(output).toContain("Scaffold new projects");
  });

  it("shows version", () => {
    const output = execSync("node dist/index.js --version").toString();
    expect(output).toMatch(/\d+\.\d+\.\d+/);
  });

  it("fails gracefully with unknown command", () => {
    try {
      execSync("node dist/index.js unknown-command", {
        stdio: "pipe",
      });
    } catch (err: any) {
      expect(err.status).toBe(1);
    }
  });
});
```

## Publishing to npm

### Scoped vs. Unscoped Packages

- **Unscoped** (`quickstarter`): Simpler install command, but good names are taken. Use for tools you expect wide adoption.
- **Scoped** (`@yourname/quickstarter`): Guaranteed availability under your namespace. Requires `--access public` flag for free accounts.

```bash
# Unscoped
npm publish

# Scoped (must specify public access)
npm publish --access public
```

### Pre-Publish Checklist

Before running `npm publish`, verify:

1. **`npm run build`** succeeds with no errors
2. **`npm pack --dry-run`** shows only the files you intend to publish
3. **Version** is bumped appropriately (semver matters)
4. **`README.md`** exists and is useful — it's the first thing people see on npmjs.com
5. **`license`** field is set in `package.json`

Run `npm pack --dry-run` religiously. It shows you exactly what will be uploaded. I once accidentally published a `node_modules` directory. That was a bad day.

### The .npmignore File

If you prefer `.npmignore` over the `files` field in `package.json`:

```
src/
tsconfig.json
.github/
tests/
*.test.ts
.env
```

I recommend the `files` whitelist approach instead — it's safer because you explicitly opt files in rather than hoping you remembered to exclude everything sensitive.

## CI/CD: Auto-Publish with GitHub Actions

Automate publishing so you never manually run `npm publish` again. Create `.github/workflows/publish.yml`:

```yaml
name: Publish to npm

on:
  release:
    types: [published]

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
          node-version: "20"
          registry-url: "https://registry.npmjs.org"

      - run: npm ci
      - run: npm run build
      - run: npm test

      - run: npm publish --provenance --access public
        env:
          NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}
```

The workflow triggers when you create a GitHub Release. The `--provenance` flag links the published package to its source repository — a supply chain security feature that npm now supports.

To set this up:

1. Generate an npm access token at npmjs.com (Granular Access Token with publish permissions)
2. Add it as `NPM_TOKEN` in your GitHub repository's Settings > Secrets
3. Create a release on GitHub — the action handles the rest

### Automating Version Bumps

For a more streamlined workflow, use `npm version` to bump and tag in one step:

```bash
npm version patch -m "Release %s"  # 1.0.0 → 1.0.1
npm version minor -m "Release %s"  # 1.0.0 → 1.1.0
npm version major -m "Release %s"  # 1.0.0 → 2.0.0
git push --follow-tags
```

Then create a GitHub Release from the tag, and CI handles the publish.

## The Complete Template

Here's the full project structure you should end up with:

```
quickstarter/
├── .github/
│   └── workflows/
│       └── publish.yml
├── src/
│   ├── index.ts          # Entry point with shebang
│   ├── commands/
│   │   └── create.ts     # Individual command modules
│   └── utils/
│       ├── output.ts     # JSON/human output helpers
│       └── errors.ts     # Custom error classes
├── dist/                  # Compiled output (gitignored)
├── package.json
├── tsconfig.json
├── .gitignore
├── .npmignore
├── LICENSE
└── README.md
```

You can clone a working version of this template:

```bash
npx degit chengyixu/ts-cli-starter my-cli-tool
cd my-cli-tool
npm install
```

## Lessons From Building 30+ CLI Tools

After shipping tools like `websnap-reader` (webpage screenshots), `ghbounty` (GitHub bounty scanner), `devpitch` (article pitch generator), `pricemon` (price monitoring), and `repo-readme-gen` (automated README creation), here are the patterns that survived contact with real users:

**Keep the default behavior useful.** Running your tool with zero flags should do something sensible. `pricemon` without arguments checks all tracked prices. `repo-readme-gen` without arguments generates a README for the current directory.

**Respect NO_COLOR.** The [no-color.org](https://no-color.org) convention is simple: if the `NO_COLOR` environment variable is set, disable all color output. Chalk respects this automatically.

**Stderr for diagnostics, stdout for data.** Spinners, progress bars, and status messages go to `stderr`. Actual output goes to `stdout`. This lets users pipe your tool's output without capturing noise: `quickstarter create my-app 2>/dev/null | jq .`

**Ship a good `--help`.** Include examples in your help text. Commander supports this:

```typescript
program
  .command("create <name>")
  .description("Create a new project")
  .addHelpText("after", `
Examples:
  $ quickstarter create my-app
  $ quickstarter create my-app --template react
  $ quickstarter create my-app --no-git --json
  `);
```

**Version your config files.** If your CLI reads a config file, include a version field. When you change the config format later, you can migrate old configs instead of breaking them.

## What's Next?

Once your CLI is published:

- Add **tab completion** with `tabtab` or `omelette`
- Support **config files** with `cosmiconfig` (reads from `package.json`, `.yourapprc`, `yourapp.config.js` automatically)
- Add **update notifications** with `update-notifier` so users know when a new version is available
- Consider **plugins** if your tool is extensible — the `commander` plugin system or `clipanion` make this manageable

The TypeScript CLI ecosystem is mature, well-documented, and genuinely pleasant to work with. The ten minutes you spend setting up your project correctly will save you hours of debugging and user support down the road.

Now go build something useful.
