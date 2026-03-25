# Building a Database Migration CLI with Prisma and TypeScript

Database migrations are the backbone of any evolving application. One bad migration in production can take down your entire service. One forgotten seed step can leave staging in an unusable state. And yet, most teams run migrations with bare `npx prisma migrate deploy` commands pasted into CI scripts with no guardrails.

In this article, we'll build a production-grade CLI wrapper around Prisma's migration system using TypeScript. The CLI will add pre/post migration hooks, multi-environment support, rollback strategies, seed management, and CI/CD integration — everything you need to stop treating migrations as an afterthought.

## Why Custom Migration Tooling Matters

Prisma Migrate is excellent out of the box. It generates SQL migration files, tracks applied migrations in a `_prisma_migrations` table, and provides `dev`, `deploy`, and `reset` commands that cover the core workflow.

But real-world projects quickly outgrow bare commands:

- **Pre-migration checks** — Is the database reachable? Are there active connections that might block DDL?
- **Post-migration actions** — Invalidate caches, notify Slack, run smoke tests.
- **Environment awareness** — Dev should auto-reset; production should require confirmation and backup.
- **Seed orchestration** — Different seed data for dev, staging, and production.
- **Audit trails** — Who ran what migration, when, against which environment?
- **Rollback planning** — Prisma doesn't support down migrations natively. You need a strategy.

A thin CLI layer solves all of these without replacing Prisma — it wraps it.

## Prisma's Migration System Overview

Before building on top of it, let's understand what Prisma gives us.

Prisma Migrate operates on a `migrations/` directory inside your Prisma schema folder. Each migration is a timestamped directory containing a `migration.sql` file:

```
prisma/
  migrations/
    20260301120000_add_users_table/
      migration.sql
    20260305143000_add_posts_table/
      migration.sql
    migration_lock.toml
  schema.prisma
```

The key commands:

| Command | Purpose |
|---------|---------|
| `prisma migrate dev` | Create + apply migrations in development |
| `prisma migrate deploy` | Apply pending migrations in production |
| `prisma migrate reset` | Drop DB, reapply all migrations, run seed |
| `prisma migrate status` | Show pending/applied migration state |

The `deploy` command is safe for CI/CD — it never creates new migrations, only applies pending ones. The `dev` command is interactive and meant for local work.

Our CLI will orchestrate these commands with additional logic layered around them.

## Project Setup

Initialize the project:

```bash
mkdir prisma-migrate-cli && cd prisma-migrate-cli
npm init -y
npm install typescript commander chalk execa dotenv zod
npm install -D @types/node tsx
npx tsc --init --target ES2022 --module NodeNext --moduleResolution NodeNext --outDir dist
```

We're using:
- **commander** — CLI argument parsing
- **chalk** — Terminal output formatting
- **execa** — Running shell commands with proper error handling
- **zod** — Validating environment configuration
- **dotenv** — Loading environment-specific `.env` files

## The CLI Entry Point

Create `src/cli.ts`:

```typescript
#!/usr/bin/env node
import { Command } from "commander";
import chalk from "chalk";
import { migrate } from "./commands/migrate.js";
import { seed } from "./commands/seed.js";
import { status } from "./commands/status.js";
import { rollback } from "./commands/rollback.js";

const program = new Command();

program
  .name("pmcli")
  .description("Production-grade Prisma migration CLI")
  .version("1.0.0");

program
  .command("migrate")
  .description("Run pending migrations")
  .option("-e, --env <environment>", "Target environment", "development")
  .option("--dry-run", "Show what would be executed without running it")
  .option("--skip-hooks", "Skip pre/post migration hooks")
  .action(migrate);

program
  .command("seed")
  .description("Run seed data for the target environment")
  .option("-e, --env <environment>", "Target environment", "development")
  .option("--fresh", "Reset and re-seed from scratch")
  .action(seed);

program
  .command("status")
  .description("Show migration status across environments")
  .option("-e, --env <environment>", "Target environment", "development")
  .action(status);

program
  .command("rollback")
  .description("Roll back the last migration")
  .option("-e, --env <environment>", "Target environment", "development")
  .option("-n, --steps <number>", "Number of migrations to roll back", "1")
  .action(rollback);

program.parse();
```

## Environment Configuration

Real projects deploy to multiple environments. Each needs its own database URL and behavior configuration. Create `src/config.ts`:

```typescript
import { z } from "zod";
import dotenv from "dotenv";
import path from "path";
import fs from "fs";

const EnvConfigSchema = z.object({
  DATABASE_URL: z.string().url(),
  DIRECT_URL: z.string().url().optional(),
  ENVIRONMENT: z.enum(["development", "staging", "production"]),
  REQUIRE_CONFIRMATION: z.boolean().default(false),
  BACKUP_BEFORE_MIGRATE: z.boolean().default(false),
  SLACK_WEBHOOK_URL: z.string().url().optional(),
});

export type EnvConfig = z.infer<typeof EnvConfigSchema>;

export function loadConfig(environment: string): EnvConfig {
  const envFile = path.resolve(process.cwd(), `.env.${environment}`);

  if (!fs.existsSync(envFile)) {
    throw new Error(
      `Environment file not found: ${envFile}\n` +
      `Create it with at minimum: DATABASE_URL=postgresql://...`
    );
  }

  dotenv.config({ path: envFile, override: true });

  const raw = {
    DATABASE_URL: process.env.DATABASE_URL,
    DIRECT_URL: process.env.DIRECT_URL,
    ENVIRONMENT: environment,
    REQUIRE_CONFIRMATION: environment === "production",
    BACKUP_BEFORE_MIGRATE: environment === "production",
    SLACK_WEBHOOK_URL: process.env.SLACK_WEBHOOK_URL,
  };

  return EnvConfigSchema.parse(raw);
}
```

Your project root would contain:
- `.env.development` — local Postgres URL
- `.env.staging` — staging database URL
- `.env.production` — production database URL (ideally injected via CI secrets)

## Building the Migrate Command with Hooks

This is the core of the CLI. Create `src/commands/migrate.ts`:

```typescript
import { execa } from "execa";
import chalk from "chalk";
import readline from "readline";
import { loadConfig, type EnvConfig } from "../config.js";
import { runHooks } from "../hooks.js";
import { createBackup } from "../backup.js";
import { logMigrationEvent } from "../audit.js";

interface MigrateOptions {
  env: string;
  dryRun?: boolean;
  skipHooks?: boolean;
}

export async function migrate(options: MigrateOptions): Promise<void> {
  const config = loadConfig(options.env);
  const startTime = Date.now();

  console.log(chalk.blue(`\n🔄 Migrating [${options.env}]`));
  console.log(chalk.gray(`   Database: ${maskUrl(config.DATABASE_URL)}\n`));

  // Production safety gate
  if (config.REQUIRE_CONFIRMATION) {
    const confirmed = await confirm(
      `You are about to migrate PRODUCTION. Type "yes" to continue: `
    );
    if (!confirmed) {
      console.log(chalk.yellow("Migration aborted."));
      return;
    }
  }

  // Pre-migration hooks
  if (!options.skipHooks) {
    await runHooks("pre-migrate", config);
  }

  // Backup (production)
  if (config.BACKUP_BEFORE_MIGRATE) {
    console.log(chalk.gray("Creating database backup..."));
    await createBackup(config);
  }

  // Dry run — just show status
  if (options.dryRun) {
    console.log(chalk.yellow("DRY RUN — showing pending migrations:\n"));
    const result = await execa("npx", ["prisma", "migrate", "status"], {
      env: { DATABASE_URL: config.DATABASE_URL },
      stdout: "pipe",
    });
    console.log(result.stdout);
    return;
  }

  // Execute migration
  try {
    const command =
      options.env === "development"
        ? ["prisma", "migrate", "dev"]
        : ["prisma", "migrate", "deploy"];

    const result = await execa("npx", command, {
      env: { DATABASE_URL: config.DATABASE_URL },
      stdout: "pipe",
      stderr: "pipe",
    });

    console.log(result.stdout);
    const duration = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(chalk.green(`\nMigration completed in ${duration}s`));

    // Post-migration hooks
    if (!options.skipHooks) {
      await runHooks("post-migrate", config);
    }

    // Audit log
    await logMigrationEvent({
      environment: options.env,
      action: "migrate",
      status: "success",
      duration: `${duration}s`,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error(chalk.red(`\nMigration failed:\n${error.stderr || error.message}`));

    await logMigrationEvent({
      environment: options.env,
      action: "migrate",
      status: "failed",
      error: error.message,
      timestamp: new Date().toISOString(),
    });

    process.exit(1);
  }
}

function maskUrl(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.password = "****";
    return parsed.toString();
  } catch {
    return "****";
  }
}

function confirm(prompt: string): Promise<boolean> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    rl.question(prompt, (answer) => {
      rl.close();
      resolve(answer.toLowerCase() === "yes");
    });
  });
}
```

## Custom Pre/Post Migration Hooks

Hooks let you plug custom logic into the migration lifecycle without modifying the core migrate command. Create `src/hooks.ts`:

```typescript
import fs from "fs";
import path from "path";
import { execa } from "execa";
import chalk from "chalk";
import type { EnvConfig } from "./config.js";

interface HookDefinition {
  name: string;
  command: string;
  args?: string[];
  environments?: string[]; // Only run in these envs; empty = all
}

interface HooksConfig {
  "pre-migrate"?: HookDefinition[];
  "post-migrate"?: HookDefinition[];
  "pre-seed"?: HookDefinition[];
  "post-seed"?: HookDefinition[];
}

export async function runHooks(
  phase: keyof HooksConfig,
  config: EnvConfig
): Promise<void> {
  const hooksPath = path.resolve(process.cwd(), "pmcli.hooks.json");

  if (!fs.existsSync(hooksPath)) return;

  const hooks: HooksConfig = JSON.parse(
    fs.readFileSync(hooksPath, "utf-8")
  );
  const phaseHooks = hooks[phase] ?? [];

  for (const hook of phaseHooks) {
    // Skip hooks not meant for this environment
    if (
      hook.environments?.length &&
      !hook.environments.includes(config.ENVIRONMENT)
    ) {
      continue;
    }

    console.log(chalk.gray(`  [hook:${phase}] ${hook.name}`));

    try {
      await execa(hook.command, hook.args ?? [], {
        env: { DATABASE_URL: config.DATABASE_URL },
        stdout: "inherit",
        stderr: "inherit",
      });
    } catch (error: any) {
      console.error(
        chalk.red(`  Hook "${hook.name}" failed: ${error.message}`)
      );
      throw error; // Abort the migration pipeline
    }
  }
}
```

Example `pmcli.hooks.json`:

```json
{
  "pre-migrate": [
    {
      "name": "Check database connectivity",
      "command": "npx",
      "args": ["prisma", "db", "execute", "--stdin", "--schema=prisma/schema.prisma"],
      "environments": ["production", "staging"]
    },
    {
      "name": "Run linter on schema",
      "command": "npx",
      "args": ["prisma", "validate"]
    }
  ],
  "post-migrate": [
    {
      "name": "Generate Prisma Client",
      "command": "npx",
      "args": ["prisma", "generate"]
    },
    {
      "name": "Notify Slack",
      "command": "node",
      "args": ["scripts/notify-slack.js"],
      "environments": ["production"]
    }
  ]
}
```

Hooks are defined declaratively and scoped to environments. A schema validation hook runs everywhere; the Slack notification only fires for production deploys.

## Seed Data Management

Different environments need different seed data. Production might need reference data (countries, currencies). Dev needs fake users and test records. Create `src/commands/seed.ts`:

```typescript
import { execa } from "execa";
import chalk from "chalk";
import path from "path";
import fs from "fs";
import { loadConfig } from "../config.js";
import { runHooks } from "../hooks.js";

interface SeedOptions {
  env: string;
  fresh?: boolean;
}

export async function seed(options: SeedOptions): Promise<void> {
  const config = loadConfig(options.env);

  console.log(chalk.blue(`\nSeeding [${options.env}]\n`));

  if (options.fresh && options.env !== "production") {
    console.log(chalk.yellow("Resetting database before seeding..."));
    await execa("npx", ["prisma", "migrate", "reset", "--force"], {
      env: { DATABASE_URL: config.DATABASE_URL },
      stdout: "inherit",
    });
  }

  if (options.fresh && options.env === "production") {
    console.error(chalk.red("Refusing to reset production database."));
    process.exit(1);
  }

  // Look for environment-specific seed file
  const seedFile = resolveSeedFile(options.env);
  console.log(chalk.gray(`Using seed file: ${seedFile}\n`));

  await runHooks("pre-seed", config);

  try {
    await execa("npx", ["tsx", seedFile], {
      env: { DATABASE_URL: config.DATABASE_URL },
      stdout: "inherit",
      stderr: "inherit",
    });
    console.log(chalk.green("\nSeeding completed."));
  } catch (error: any) {
    console.error(chalk.red(`Seeding failed: ${error.message}`));
    process.exit(1);
  }

  await runHooks("post-seed", config);
}

function resolveSeedFile(env: string): string {
  const candidates = [
    `prisma/seeds/${env}.ts`,      // prisma/seeds/development.ts
    `prisma/seeds/${env}/index.ts`, // prisma/seeds/development/index.ts
    `prisma/seed.ts`,              // fallback to default
  ];

  for (const candidate of candidates) {
    const full = path.resolve(process.cwd(), candidate);
    if (fs.existsSync(full)) return full;
  }

  throw new Error(
    `No seed file found. Create one at: prisma/seeds/${env}.ts`
  );
}
```

Organize your seeds by environment:

```
prisma/
  seeds/
    development.ts   # Faker-generated test data
    staging.ts       # Subset of production-like data
    production.ts    # Reference data only (countries, roles, etc.)
    shared/
      roles.ts       # Shared across all environments
      currencies.ts
```

A development seed file might look like:

```typescript
// prisma/seeds/development.ts
import { PrismaClient } from "@prisma/client";
import { seedRoles } from "./shared/roles.js";
import { seedCurrencies } from "./shared/currencies.js";

const prisma = new PrismaClient();

async function main() {
  await seedRoles(prisma);
  await seedCurrencies(prisma);

  // Dev-only: create test users
  await prisma.user.createMany({
    data: Array.from({ length: 50 }, (_, i) => ({
      email: `user${i}@test.local`,
      name: `Test User ${i}`,
      role: i === 0 ? "ADMIN" : "USER",
    })),
    skipDuplicates: true,
  });

  console.log("Seeded 50 test users");
}

main()
  .then(() => prisma.$disconnect())
  .catch((e) => {
    console.error(e);
    prisma.$disconnect();
    process.exit(1);
  });
```

## Rollback Strategies

Prisma doesn't support down migrations. This is a deliberate design choice — down migrations are rarely tested and frequently broken when you actually need them. But you still need rollback strategies.

Our CLI offers two approaches. Create `src/commands/rollback.ts`:

```typescript
import { execa } from "execa";
import chalk from "chalk";
import fs from "fs";
import path from "path";
import { loadConfig } from "../config.js";
import { createBackup } from "../backup.js";

interface RollbackOptions {
  env: string;
  steps: string;
}

export async function rollback(options: RollbackOptions): Promise<void> {
  const config = loadConfig(options.env);
  const steps = parseInt(options.steps, 10);

  console.log(chalk.yellow(`\nRolling back ${steps} migration(s) on [${options.env}]\n`));

  if (options.env === "production") {
    console.log(chalk.yellow("Creating backup before rollback..."));
    await createBackup(config);
  }

  // Strategy 1: For dev — use migrate reset + re-apply up to N-steps
  if (options.env === "development") {
    console.log(chalk.gray("Development: resetting and re-applying migrations..."));
    await execa("npx", ["prisma", "migrate", "reset", "--force"], {
      env: { DATABASE_URL: config.DATABASE_URL },
      stdout: "inherit",
    });
    console.log(chalk.green("Database reset to clean state."));
    return;
  }

  // Strategy 2: For staging/prod — apply a compensating migration
  const migrationsDir = path.resolve(process.cwd(), "prisma/migrations");
  const migrations = fs
    .readdirSync(migrationsDir)
    .filter((d) => !d.startsWith(".") && d !== "migration_lock.toml")
    .sort();

  const toRollBack = migrations.slice(-steps);
  console.log(chalk.gray("Migrations to roll back:"));
  toRollBack.forEach((m) => console.log(chalk.gray(`  - ${m}`)));

  // Check for corresponding rollback SQL files
  const rollbackFiles: string[] = [];
  for (const migration of toRollBack) {
    const rollbackSql = path.join(migrationsDir, migration, "rollback.sql");
    if (!fs.existsSync(rollbackSql)) {
      console.error(
        chalk.red(
          `\nNo rollback.sql found for ${migration}.\n` +
          `Create one at: prisma/migrations/${migration}/rollback.sql\n` +
          `This file should contain the SQL to reverse the migration.`
        )
      );
      process.exit(1);
    }
    rollbackFiles.push(rollbackSql);
  }

  // Execute rollback SQL in reverse order
  for (const file of rollbackFiles.reverse()) {
    const sql = fs.readFileSync(file, "utf-8");
    console.log(chalk.gray(`\nExecuting: ${path.basename(path.dirname(file))}/rollback.sql`));

    await execa("npx", ["prisma", "db", "execute", "--stdin", "--schema=prisma/schema.prisma"], {
      input: sql,
      env: { DATABASE_URL: config.DATABASE_URL },
      stdout: "inherit",
    });

    // Mark migration as rolled back in the tracking table
    const migrationName = path.basename(path.dirname(file));
    const cleanupSql = `DELETE FROM _prisma_migrations WHERE migration_name = '${migrationName}';`;
    await execa("npx", ["prisma", "db", "execute", "--stdin", "--schema=prisma/schema.prisma"], {
      input: cleanupSql,
      env: { DATABASE_URL: config.DATABASE_URL },
    });
  }

  console.log(chalk.green("\nRollback completed."));
  console.log(
    chalk.yellow(
      "Important: Update your schema.prisma to match the rolled-back state,\n" +
      "then run `npx prisma generate` to regenerate the client."
    )
  );
}
```

The pattern: every migration directory can include an optional `rollback.sql` alongside `migration.sql`. When you create a migration that adds a column, immediately write the rollback SQL that drops it. This "write it while you remember" approach is far more reliable than trying to reverse-engineer rollbacks during an incident.

```
prisma/migrations/20260305143000_add_posts_table/
  migration.sql     # CREATE TABLE posts (...)
  rollback.sql      # DROP TABLE IF EXISTS posts;
```

## Audit Logging

Every migration action gets logged. Create `src/audit.ts`:

```typescript
import fs from "fs";
import path from "path";

interface MigrationEvent {
  environment: string;
  action: string;
  status: string;
  duration?: string;
  error?: string;
  timestamp: string;
}

export async function logMigrationEvent(event: MigrationEvent): Promise<void> {
  const logFile = path.resolve(process.cwd(), ".pmcli-audit.jsonl");

  const entry = JSON.stringify({
    ...event,
    user: process.env.USER || "unknown",
    ci: !!process.env.CI,
  });

  fs.appendFileSync(logFile, entry + "\n");
}
```

## Database Backup Utility

Create `src/backup.ts`:

```typescript
import { execa } from "execa";
import path from "path";
import chalk from "chalk";
import type { EnvConfig } from "./config.js";

export async function createBackup(config: EnvConfig): Promise<string> {
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupFile = path.resolve(
    process.cwd(),
    `backups/backup-${config.ENVIRONMENT}-${timestamp}.sql`
  );

  const url = new URL(config.DATABASE_URL);

  await execa("pg_dump", [
    "--host", url.hostname,
    "--port", url.port || "5432",
    "--username", url.username,
    "--dbname", url.pathname.slice(1),
    "--file", backupFile,
    "--format", "custom",
    "--no-owner",
  ], {
    env: { PGPASSWORD: url.password },
  });

  console.log(chalk.gray(`Backup saved: ${backupFile}`));
  return backupFile;
}
```

## CI/CD Integration

The CLI is designed to run in CI without modification. Create a GitHub Actions workflow:

```yaml
# .github/workflows/migrate.yml
name: Database Migration

on:
  push:
    branches: [main]
    paths:
      - "prisma/migrations/**"
      - "prisma/schema.prisma"

jobs:
  migrate-staging:
    runs-on: ubuntu-latest
    environment: staging
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npm ci
      - run: npx pmcli migrate --env staging --skip-hooks
        env:
          DATABASE_URL: ${{ secrets.STAGING_DATABASE_URL }}

  migrate-production:
    needs: migrate-staging
    runs-on: ubuntu-latest
    environment: production  # Requires manual approval in GitHub
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npm ci
      - run: npx pmcli migrate --env production
        env:
          DATABASE_URL: ${{ secrets.PRODUCTION_DATABASE_URL }}
          SLACK_WEBHOOK_URL: ${{ secrets.SLACK_WEBHOOK_URL }}
```

Key decisions in this pipeline:

1. **Trigger on migration file changes** — not every push. No migration files changed? No deploy.
2. **Staging deploys first** — production only runs after staging succeeds.
3. **GitHub environment protection** — production requires manual approval via GitHub's environment rules.
4. **Secrets injected at runtime** — database URLs never touch config files.

## The Migration Status Command

Create `src/commands/status.ts` for visibility across environments:

```typescript
import { execa } from "execa";
import chalk from "chalk";
import { loadConfig } from "../config.js";

interface StatusOptions {
  env: string;
}

export async function status(options: StatusOptions): Promise<void> {
  const config = loadConfig(options.env);

  console.log(chalk.blue(`\nMigration status [${options.env}]\n`));

  try {
    const result = await execa("npx", ["prisma", "migrate", "status"], {
      env: { DATABASE_URL: config.DATABASE_URL },
      stdout: "pipe",
      stderr: "pipe",
    });

    console.log(result.stdout);
  } catch (error: any) {
    // Prisma exits non-zero when there are pending migrations
    if (error.stdout) {
      console.log(error.stdout);
    }
    if (error.stderr?.includes("Database schema is not empty")) {
      console.log(
        chalk.yellow("\nDatabase has a schema drift. Run migrations to resolve.")
      );
    }
  }
}
```

## Package Configuration

Add the binary to your `package.json`:

```json
{
  "name": "pmcli",
  "version": "1.0.0",
  "type": "module",
  "bin": {
    "pmcli": "./dist/cli.js"
  },
  "scripts": {
    "build": "tsc",
    "dev": "tsx src/cli.ts",
    "migrate:dev": "tsx src/cli.ts migrate --env development",
    "migrate:staging": "tsx src/cli.ts migrate --env staging",
    "migrate:prod": "tsx src/cli.ts migrate --env production"
  }
}
```

## Usage in Practice

Once installed, the workflow becomes:

```bash
# Check what's pending
pmcli status --env staging

# Run migrations in dev (auto-creates + applies)
pmcli migrate --env development

# Preview what would run in production
pmcli migrate --env production --dry-run

# Deploy to production (with backup, confirmation, hooks)
pmcli migrate --env production

# Seed staging with test data
pmcli seed --env staging --fresh

# Roll back last migration in staging
pmcli rollback --env staging --steps 1
```

## Key Takeaways

Building a CLI wrapper around Prisma Migrate isn't about replacing Prisma — it's about encoding your team's deployment practices into a repeatable, auditable tool. The primitives Prisma provides (SQL-based migrations, a tracking table, clear dev/deploy separation) are solid. What's missing is the organizational layer: hooks, environment awareness, rollback planning, and CI integration.

The full source for this CLI is under 500 lines of TypeScript. It took less time to build than the last production migration incident took to resolve. That's the ROI of migration tooling — you invest a few hours once to avoid panicked debugging at 2 AM.

Start with what hurts most. If your team has no migration safety net in production, add the backup and confirmation gate. If seed data is a mess, add environment-specific seed files. Build the CLI incrementally, the same way you build your schema — one migration at a time.
