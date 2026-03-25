# Environment Variables in CLI Tools: dotenv, cross-env, and Best Practices

Environment variables are the backbone of configurable CLI tools. They let users customize behavior without touching code, manage secrets safely, and adapt tools across development, staging, and production environments. Yet many CLI authors handle them poorly — hardcoding defaults, ignoring platform differences, or leaking secrets into version control.

This guide covers everything you need to know about environment variables in Node.js CLI tools: loading `.env` files, choosing between dotenv libraries, handling cross-platform quirks, establishing a clear precedence chain, and validating configuration at startup.

## Loading .env Files in CLI Tools

The `.env` file convention originated in the Ruby world and has become universal. A `.env` file sits in your project root and contains key-value pairs:

```
DATABASE_URL=postgres://localhost:5432/myapp
API_KEY=sk-abc123
LOG_LEVEL=debug
```

In a CLI tool, you typically load these early in your entry point before any configuration is read. The standard approach uses the `dotenv` package:

```javascript
import dotenv from 'dotenv';
import { resolve } from 'path';

// Load from the user's current working directory
dotenv.config({ path: resolve(process.cwd(), '.env') });

// Now process.env.DATABASE_URL is available
```

The key decision for CLI authors is *where* to look for the `.env` file. A web framework can assume it lives at the project root. A CLI tool needs more thought. Common strategies include searching the current working directory, walking up the directory tree (like how Git finds `.git`), or checking a user-level config directory like `~/.config/yourtool/.env`.

```javascript
import { existsSync } from 'fs';
import { resolve, dirname } from 'path';

function findEnvFile(startDir) {
  let dir = startDir;
  while (true) {
    const envPath = resolve(dir, '.env');
    if (existsSync(envPath)) return envPath;
    const parent = dirname(dir);
    if (parent === dir) return null; // reached filesystem root
    dir = parent;
  }
}
```

## dotenv vs dotenv-expand vs dotenvx

The ecosystem offers several libraries for loading `.env` files, each with different capabilities.

**dotenv** is the original and most widely used. It parses `.env` files and sets values on `process.env`. It handles quoted values, multiline strings, and comments. It does *not* override existing environment variables by default — a deliberate design choice that respects the deployment environment.

```javascript
import dotenv from 'dotenv';
dotenv.config(); // will not override existing env vars
```

**dotenv-expand** extends dotenv with variable interpolation. If your `.env` file references other variables, dotenv alone will not resolve them:

```
BASE_URL=https://api.example.com
USERS_ENDPOINT=${BASE_URL}/users
```

With dotenv-expand, `USERS_ENDPOINT` resolves to the full URL:

```javascript
import dotenv from 'dotenv';
import { expand } from 'dotenv-expand';

const env = dotenv.config();
expand(env);
// process.env.USERS_ENDPOINT === "https://api.example.com/users"
```

**dotenvx** is the newer, more opinionated tool from the dotenv creator. It adds encryption (so you *can* commit `.env` files safely), multiple environment support out of the box, and a CLI runner (`dotenvx run -- node app.js`). For CLI tools that need to distribute encrypted configuration, dotenvx is worth evaluating. It also supports `.env.vault` files for team-shared encrypted secrets.

For most CLI tools, plain `dotenv` is sufficient. Reach for `dotenv-expand` when your configuration values reference each other. Consider `dotenvx` when you need encrypted secrets or want a runtime wrapper approach.

## cross-env for Cross-Platform Scripts

Setting environment variables inline works differently across platforms. On Unix:

```bash
NODE_ENV=production mytool build
```

On Windows (cmd):

```cmd
set NODE_ENV=production && mytool build
```

On Windows (PowerShell):

```powershell
$env:NODE_ENV="production"; mytool build
```

This is a nightmare for package.json scripts that should work everywhere. `cross-env` solves it:

```json
{
  "scripts": {
    "build": "cross-env NODE_ENV=production mytool build"
  }
}
```

`cross-env` parses the variable assignment and sets it correctly on any platform before spawning the child process. If your CLI tool's documentation includes example npm scripts, recommend `cross-env` to your users. If your CLI tool itself spawns child processes and needs to forward environment variables, use `cross-spawn` (the underlying library) instead of Node's `child_process.spawn` for consistent behavior.

For CLI tool authors, there is a subtlety: `process.env` in Node.js is case-insensitive on Windows but case-sensitive on Linux and macOS. Always document the exact casing you expect and be consistent internally.

## Precedence: CLI Args > Env Vars > .env > Defaults

A well-designed CLI tool respects a clear precedence chain for configuration values. From highest to lowest priority:

1. **CLI arguments** (`--port 3000`) — explicit user intent for this invocation
2. **Environment variables** (`PORT=3000`) — session or deployment-level config
3. **`.env` file values** — project-level defaults
4. **Hardcoded defaults** — sensible fallbacks in your code

Implementing this is straightforward:

```javascript
function getConfig(cliArgs) {
  dotenv.config(); // loads .env without overriding existing env vars

  return {
    port: cliArgs.port ?? parseInt(process.env.PORT) ?? 3000,
    logLevel: cliArgs.logLevel ?? process.env.LOG_LEVEL ?? 'info',
    apiUrl: cliArgs.apiUrl ?? process.env.API_URL ?? 'https://api.example.com',
  };
}
```

The reason dotenv does not override existing environment variables by default is precisely to support this chain. If a user sets `PORT=8080` in their shell, the `.env` file's `PORT=3000` will not clobber it.

Document this precedence chain in your CLI's `--help` output or README. Users should never have to read your source code to understand which value wins.

## Multi-Environment: .env.development, .env.production

Real projects need different configuration per environment. The convention, popularized by Create React App and Vite, uses suffixed files:

- `.env` — shared defaults, loaded in all environments
- `.env.local` — local overrides, always gitignored
- `.env.development` — development-specific values
- `.env.production` — production-specific values

The loading order matters. A typical implementation:

```javascript
function loadEnvFiles(environment) {
  const files = [
    `.env.${environment}.local`,
    `.env.${environment}`,
    '.env.local',
    '.env',
  ];

  // Load in reverse priority: .env first, specific overrides last
  for (const file of files.reverse()) {
    dotenv.config({ path: resolve(process.cwd(), file) });
  }
}

loadEnvFiles(process.env.NODE_ENV || 'development');
```

Since dotenv does not override existing values, loading the highest-priority file first ensures its values stick. Lower-priority files only fill in variables that are not yet defined.

For CLI tools, consider supporting a `--env` flag that lets users specify the environment explicitly rather than relying on `NODE_ENV`.

## Secrets: Never Commit .env, Use .env.example

This cannot be overstated: **never commit `.env` files to version control**. They contain secrets — API keys, database passwords, tokens — that should not be in your Git history. Even in private repositories, leaked credentials in Git history are a top attack vector.

Your `.gitignore` should always include:

```
.env
.env.local
.env.*.local
```

Instead, commit a `.env.example` file that documents every variable your tool expects, with placeholder values:

```
# Database connection
DATABASE_URL=postgres://user:password@localhost:5432/dbname

# API authentication
API_KEY=your-api-key-here

# Optional: logging level (debug, info, warn, error)
LOG_LEVEL=info
```

As a CLI tool author, generate this file automatically. Add a command like `mytool init` that creates `.env.example` (or `.env` from the example) and adds `.env` to `.gitignore`.

## Validation with Zod or Joi

Loading environment variables is only half the battle. You also need to validate them. Missing or malformed values should fail fast at startup with a clear error, not cause a cryptic crash deep in business logic ten minutes later.

Zod is the most popular choice in the TypeScript ecosystem:

```javascript
import { z } from 'zod';

const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  API_KEY: z.string().min(1, 'API_KEY is required'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  ENABLE_CACHE: z.coerce.boolean().default(true),
});

function validateEnv() {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    console.error('Invalid environment configuration:');
    for (const issue of result.error.issues) {
      console.error(`  ${issue.path.join('.')}: ${issue.message}`);
    }
    process.exit(1);
  }
  return result.data;
}
```

The `z.coerce` variants handle the fact that all `process.env` values are strings. Joi offers similar functionality with `Joi.object().keys()` and works well in plain JavaScript projects without TypeScript.

Validated environment objects also give you type safety throughout your codebase, eliminating the `process.env.MAYBE_UNDEFINED` problem.

## Docker and CI/CD Considerations

In containerized deployments, environment variables are the *primary* configuration mechanism. Docker Compose uses `.env` files natively:

```yaml
services:
  app:
    env_file:
      - .env
      - .env.production
    environment:
      - NODE_ENV=production
```

Note that Docker Compose's `environment` key takes precedence over `env_file`, mirroring the precedence chain we established earlier.

In CI/CD pipelines (GitHub Actions, GitLab CI, CircleCI), secrets are injected as environment variables through the platform's secret management. Your CLI tool should work seamlessly here because it already respects `process.env` values over `.env` files.

For GitHub Actions:

```yaml
- name: Run migrations
  run: mytool db:migrate
  env:
    DATABASE_URL: ${{ secrets.DATABASE_URL }}
```

Design your CLI tool so it works *without* a `.env` file when all required variables are present in the environment. This makes containerized and CI deployments frictionless. The validation layer from the previous section guarantees that missing values are caught regardless of how they were supposed to be provided.

## Wrapping Up

Environment variables seem simple, but getting them right in a CLI tool requires deliberate choices. Load `.env` files relative to the user's context. Pick the right dotenv variant for your needs. Establish and document a clear precedence chain. Use suffixed files for multi-environment support. Never commit secrets. Validate everything at startup. Design for Docker and CI from day one.

A CLI tool that handles environment variables well earns trust. It tells users: this tool respects your deployment context, protects your secrets, and fails clearly when something is misconfigured. That reliability is what separates tools people adopt from tools people abandon.
