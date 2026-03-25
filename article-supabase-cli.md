# Building a Supabase Admin CLI with TypeScript

Managing your Supabase project from a web dashboard works fine when you are clicking through a handful of tables. But when you are juggling multiple environments, running bulk operations, or automating deployment pipelines, a purpose-built CLI tool changes the game. In this article we will build **supa-admin**, a TypeScript CLI that gives you full control over your Supabase project — tables, auth, storage, edge functions, and migrations — without ever leaving the terminal.

## Why Manage Supabase from the Terminal

The Supabase dashboard is great for exploration, but production workflows demand repeatability. A CLI lets you:

- **Script bulk operations** — seed 10,000 rows, disable a batch of users, or purge a storage bucket in one command.
- **Integrate with CI/CD** — run migrations and deploy edge functions from GitHub Actions.
- **Switch environments instantly** — point the same command at dev, staging, or prod with a flag.
- **Audit everything** — pipe output to logs, diff schema changes, and version-control your workflow.

The official `supabase` CLI handles project scaffolding and local development. What it does not do is give you a lightweight admin interface for day-to-day data operations. That is what we are building.

## Project Setup

Start with a clean TypeScript CLI scaffold:

```bash
mkdir supa-admin && cd supa-admin
npm init -y
npm install @supabase/supabase-js commander dotenv chalk
npm install -D typescript @types/node tsx
npx tsc --init --target ES2022 --module NodeNext --moduleResolution NodeNext --outDir dist
```

Create a `.env` file for your default environment:

```
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_KEY=eyJhbGciOiJIUzI1NiIs...
```

The service role key is critical here. The anon key enforces Row Level Security, which is exactly what you want in a client app but not in an admin tool. The service key bypasses RLS and gives you full access.

Now wire up the Supabase client in `src/client.ts`:

```typescript
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
import { resolve } from "path";

export function getClient(env: string = "default"): SupabaseClient {
  const envFile = env === "default" ? ".env" : `.env.${env}`;
  dotenv.config({ path: resolve(process.cwd(), envFile), override: true });

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_KEY;

  if (!url || !key) {
    throw new Error(`Missing SUPABASE_URL or SUPABASE_SERVICE_KEY in ${envFile}`);
  }

  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
```

We disable session persistence because a CLI is stateless — every invocation is a fresh process.

## Listing Tables, Rows, and Schemas

Supabase exposes PostgreSQL's `information_schema` through the API. Query it to list every table and its columns:

```typescript
import { program } from "commander";
import { getClient } from "./client.js";
import chalk from "chalk";

program
  .command("tables")
  .description("List all tables in the public schema")
  .option("-e, --env <env>", "environment", "default")
  .action(async ({ env }) => {
    const sb = getClient(env);
    const { data, error } = await sb
      .from("information_schema.tables" as any)
      .select("table_name")
      .eq("table_schema", "public")
      .eq("table_type", "BASE TABLE");

    if (error) {
      // Fallback: use rpc or raw SQL via pg_catalog
      const { data: rpcData } = await sb.rpc("get_public_tables");
      console.log(rpcData);
      return;
    }

    data?.forEach((t: any) => console.log(chalk.green(t.table_name)));
  });
```

For a more reliable approach, create a Postgres function that the CLI can call:

```sql
-- Run this once in the SQL Editor
create or replace function get_public_tables()
returns table (table_name text, row_count bigint) as $$
  select schemaname || '.' || relname as table_name,
         n_live_tup as row_count
  from pg_stat_user_tables
  where schemaname = 'public'
  order by n_live_tup desc;
$$ language sql security definer;
```

Now `supa-admin tables` prints every table with its approximate row count. Add a `rows` command to inspect data:

```typescript
program
  .command("rows <table>")
  .description("List rows from a table")
  .option("-l, --limit <n>", "max rows", "20")
  .option("-o, --offset <n>", "offset", "0")
  .option("-s, --select <cols>", "columns to select", "*")
  .option("-e, --env <env>", "environment", "default")
  .action(async (table, opts) => {
    const sb = getClient(opts.env);
    const { data, error } = await sb
      .from(table)
      .select(opts.select)
      .range(Number(opts.offset), Number(opts.offset) + Number(opts.limit) - 1);

    if (error) return console.error(chalk.red(error.message));
    console.table(data);
  });
```

The `console.table` call formats output as an ASCII table, perfect for terminal inspection.

## CRUD Operations from the Command Line

Expose insert, update, and delete as subcommands. Each accepts JSON from stdin or as an argument:

```typescript
program
  .command("insert <table>")
  .description("Insert a row (pass JSON as argument or pipe from stdin)")
  .option("-e, --env <env>", "environment", "default")
  .option("-d, --data <json>", "JSON row data")
  .action(async (table, opts) => {
    const sb = getClient(opts.env);
    const input = opts.data ?? await readStdin();
    const row = JSON.parse(input);

    const { data, error } = await sb.from(table).insert(row).select();
    if (error) return console.error(chalk.red(error.message));
    console.log(chalk.green("Inserted:"), data);
  });

program
  .command("update <table>")
  .description("Update rows matching a filter")
  .requiredOption("-f, --filter <col=val>", "equality filter")
  .requiredOption("-d, --data <json>", "JSON fields to update")
  .option("-e, --env <env>", "environment", "default")
  .action(async (table, opts) => {
    const sb = getClient(opts.env);
    const [col, val] = opts.filter.split("=");
    const updates = JSON.parse(opts.data);

    const { data, error } = await sb
      .from(table)
      .update(updates)
      .eq(col, val)
      .select();

    if (error) return console.error(chalk.red(error.message));
    console.log(chalk.green(`Updated ${data?.length} row(s)`));
  });

program
  .command("delete <table>")
  .description("Delete rows matching a filter")
  .requiredOption("-f, --filter <col=val>", "equality filter")
  .option("-e, --env <env>", "environment", "default")
  .option("--confirm", "skip confirmation prompt")
  .action(async (table, opts) => {
    const sb = getClient(opts.env);
    const [col, val] = opts.filter.split("=");

    if (!opts.confirm) {
      const ok = await promptConfirm(`Delete from ${table} where ${col}=${val}?`);
      if (!ok) return;
    }

    const { error, count } = await sb
      .from(table)
      .delete({ count: "exact" })
      .eq(col, val);

    if (error) return console.error(chalk.red(error.message));
    console.log(chalk.green(`Deleted ${count} row(s)`));
  });
```

Piping JSON from files makes bulk inserts trivial:

```bash
cat users.json | supa-admin insert profiles
supa-admin update profiles -f "role=guest" -d '{"role":"member"}'
supa-admin delete sessions -f "expired=true" --confirm
```

## Database Migrations Management

For migrations, store SQL files in a `migrations/` directory with timestamp prefixes and track which ones have been applied:

```typescript
program
  .command("migrate")
  .description("Run pending migrations")
  .option("-e, --env <env>", "environment", "default")
  .action(async ({ env }) => {
    const sb = getClient(env);

    // Ensure tracking table exists
    await sb.rpc("exec_sql", {
      query: `CREATE TABLE IF NOT EXISTS _migrations (
        name TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ DEFAULT now()
      )`,
    });

    // Get already-applied migrations
    const { data: applied } = await sb
      .from("_migrations")
      .select("name");
    const appliedSet = new Set(applied?.map((m: any) => m.name));

    // Read migration files
    const dir = resolve(process.cwd(), "migrations");
    const files = readdirSync(dir).filter(f => f.endsWith(".sql")).sort();

    for (const file of files) {
      if (appliedSet.has(file)) continue;

      const sql = readFileSync(resolve(dir, file), "utf-8");
      console.log(chalk.yellow(`Applying ${file}...`));

      const { error } = await sb.rpc("exec_sql", { query: sql });
      if (error) {
        console.error(chalk.red(`Failed: ${error.message}`));
        process.exit(1);
      }

      await sb.from("_migrations").insert({ name: file });
      console.log(chalk.green(`Applied ${file}`));
    }

    console.log(chalk.green("All migrations applied."));
  });
```

You will need a Postgres function `exec_sql` that runs arbitrary SQL (guard this carefully in production):

```sql
create or replace function exec_sql(query text)
returns void as $$
begin execute query; end;
$$ language plpgsql security definer;
```

Now `supa-admin migrate --env prod` runs every pending `.sql` file in order.

## Storage Bucket Operations

The Supabase storage API maps cleanly to CLI commands for uploading, downloading, and listing files:

```typescript
program
  .command("storage:list [bucket]")
  .description("List buckets or files in a bucket")
  .option("-p, --path <path>", "folder path", "")
  .option("-e, --env <env>", "environment", "default")
  .action(async (bucket, opts) => {
    const sb = getClient(opts.env);

    if (!bucket) {
      const { data } = await sb.storage.listBuckets();
      data?.forEach((b) =>
        console.log(`${chalk.cyan(b.name)}  public=${b.public}`)
      );
      return;
    }

    const { data, error } = await sb.storage.from(bucket).list(opts.path, {
      limit: 100,
      sortBy: { column: "name", order: "asc" },
    });

    if (error) return console.error(chalk.red(error.message));
    data?.forEach((f) => {
      const size = f.metadata?.size
        ? `${(f.metadata.size / 1024).toFixed(1)}KB`
        : "dir";
      console.log(`${chalk.white(f.name)}  ${chalk.dim(size)}`);
    });
  });

program
  .command("storage:upload <bucket> <filePath>")
  .description("Upload a file to a bucket")
  .option("-t, --target <path>", "remote path (defaults to filename)")
  .option("-e, --env <env>", "environment", "default")
  .action(async (bucket, filePath, opts) => {
    const sb = getClient(opts.env);
    const fileBuffer = readFileSync(resolve(filePath));
    const remotePath = opts.target ?? filePath.split("/").pop();

    const { error } = await sb.storage
      .from(bucket)
      .upload(remotePath!, fileBuffer, { upsert: true });

    if (error) return console.error(chalk.red(error.message));
    console.log(chalk.green(`Uploaded to ${bucket}/${remotePath}`));
  });

program
  .command("storage:download <bucket> <remotePath>")
  .description("Download a file from a bucket")
  .option("-o, --output <path>", "local output path")
  .option("-e, --env <env>", "environment", "default")
  .action(async (bucket, remotePath, opts) => {
    const sb = getClient(opts.env);
    const { data, error } = await sb.storage.from(bucket).download(remotePath);

    if (error) return console.error(chalk.red(error.message));

    const outPath = opts.output ?? remotePath.split("/").pop()!;
    const buffer = Buffer.from(await data!.arrayBuffer());
    writeFileSync(resolve(outPath), buffer);
    console.log(chalk.green(`Downloaded to ${outPath}`));
  });
```

## Auth User Management

Managing users from the CLI is essential for debugging auth issues and bulk operations. The `supabase-js` admin API (available with the service key) provides everything we need:

```typescript
program
  .command("users:list")
  .description("List auth users")
  .option("-p, --page <n>", "page number", "1")
  .option("-s, --per-page <n>", "users per page", "50")
  .option("-e, --env <env>", "environment", "default")
  .action(async (opts) => {
    const sb = getClient(opts.env);
    const { data, error } = await sb.auth.admin.listUsers({
      page: Number(opts.page),
      perPage: Number(opts.perPage),
    });

    if (error) return console.error(chalk.red(error.message));

    data.users.forEach((u) => {
      const status = u.banned_until ? chalk.red("banned") : chalk.green("active");
      console.log(`${u.id}  ${u.email ?? "no-email"}  ${status}  ${u.created_at}`);
    });
    console.log(chalk.dim(`Total: ${data.users.length} users`));
  });

program
  .command("users:create")
  .description("Create a new user")
  .requiredOption("--email <email>", "user email")
  .requiredOption("--password <pass>", "user password")
  .option("--meta <json>", "user metadata as JSON", "{}")
  .option("-e, --env <env>", "environment", "default")
  .action(async (opts) => {
    const sb = getClient(opts.env);
    const { data, error } = await sb.auth.admin.createUser({
      email: opts.email,
      password: opts.password,
      user_metadata: JSON.parse(opts.meta),
      email_confirm: true,
    });

    if (error) return console.error(chalk.red(error.message));
    console.log(chalk.green(`Created user ${data.user.id} (${data.user.email})`));
  });

program
  .command("users:disable <userId>")
  .description("Ban/disable a user")
  .option("--duration <hours>", "ban duration in hours (omit for permanent)")
  .option("-e, --env <env>", "environment", "default")
  .action(async (userId, opts) => {
    const sb = getClient(opts.env);
    const banDuration = opts.duration ? `${opts.duration}h` : "876000h"; // ~100 years

    const { error } = await sb.auth.admin.updateUserById(userId, {
      ban_duration: banDuration,
    });

    if (error) return console.error(chalk.red(error.message));
    console.log(chalk.green(`User ${userId} has been disabled`));
  });
```

## Edge Function Deployment from CLI

While the official Supabase CLI handles edge function deployment, we can integrate it into our admin tool for a unified experience:

```typescript
import { execSync } from "child_process";

program
  .command("functions:deploy <name>")
  .description("Deploy an edge function")
  .option("-e, --env <env>", "environment", "default")
  .option("--no-verify-jwt", "disable JWT verification")
  .action(async (name, opts) => {
    const envConfig = loadEnvConfig(opts.env);
    const args = [`supabase functions deploy ${name}`];
    args.push(`--project-ref ${envConfig.projectRef}`);

    if (opts.verifyJwt === false) args.push("--no-verify-jwt");

    try {
      console.log(chalk.yellow(`Deploying function: ${name}...`));
      execSync(args.join(" "), { stdio: "inherit" });
      console.log(chalk.green(`Function ${name} deployed successfully`));
    } catch {
      console.error(chalk.red("Deployment failed"));
      process.exit(1);
    }
  });

program
  .command("functions:list")
  .description("List deployed edge functions")
  .option("-e, --env <env>", "environment", "default")
  .action(async ({ env }) => {
    const sb = getClient(env);
    // Use the Management API via fetch since supabase-js doesn't expose this
    const res = await fetch(
      `${process.env.SUPABASE_URL}/functions/v1/`,
      { headers: { Authorization: `Bearer ${process.env.SUPABASE_SERVICE_KEY}` } }
    );

    if (!res.ok) {
      console.error(chalk.red(`Failed to list functions: ${res.statusText}`));
      return;
    }

    const functions = await res.json();
    functions.forEach((fn: any) => {
      console.log(`${chalk.cyan(fn.name)}  v${fn.version}  ${fn.status}`);
    });
  });
```

## Environment Switching

The environment system is the backbone of the CLI. Each environment gets its own `.env` file:

```
.env            # default (local dev)
.env.staging    # staging
.env.prod       # production
```

Every command accepts `--env` or `-e`:

```bash
supa-admin tables                      # uses .env (dev)
supa-admin tables --env staging        # uses .env.staging
supa-admin rows users -e prod          # uses .env.prod
supa-admin migrate -e prod             # run migrations on production
```

For extra safety, add a confirmation prompt when targeting production:

```typescript
function withEnvGuard(env: string, action: string): boolean {
  if (env === "prod") {
    console.log(chalk.bgRed.white(` WARNING: Running "${action}" on PRODUCTION `));
    // In a real CLI, use inquirer or similar for interactive confirmation
    // For non-interactive (CI), check for --confirm flag
    return true;
  }
  return true;
}
```

Add a config command to quickly check which environment you are pointing at:

```typescript
program
  .command("env [name]")
  .description("Show current environment config or switch")
  .action((name) => {
    const env = name ?? "default";
    const envFile = env === "default" ? ".env" : `.env.${env}`;
    dotenv.config({ path: resolve(process.cwd(), envFile), override: true });

    console.log(chalk.cyan(`Environment: ${env}`));
    console.log(`  URL: ${process.env.SUPABASE_URL}`);
    console.log(`  Key: ${process.env.SUPABASE_SERVICE_KEY?.slice(0, 20)}...`);
  });
```

## Wiring It All Together

The entry point in `src/index.ts` assembles everything:

```typescript
#!/usr/bin/env node
import { program } from "commander";

program
  .name("supa-admin")
  .version("1.0.0")
  .description("Admin CLI for Supabase projects");

// Import and register all command modules
import "./commands/tables.js";
import "./commands/rows.js";
import "./commands/crud.js";
import "./commands/migrate.js";
import "./commands/storage.js";
import "./commands/users.js";
import "./commands/functions.js";
import "./commands/env.js";

program.parse();
```

Add the bin field to `package.json`:

```json
{
  "bin": { "supa-admin": "./dist/index.js" },
  "scripts": {
    "build": "tsc",
    "dev": "tsx src/index.ts"
  }
}
```

Run `npm link` and you have `supa-admin` available globally.

## Practical Workflow

Here is what a typical morning looks like with this tool:

```bash
# Check the production database
supa-admin tables -e prod
supa-admin rows orders -e prod -l 5 -s "id,status,created_at"

# Run the latest migration on staging first
supa-admin migrate -e staging

# Looks good — apply to production
supa-admin migrate -e prod

# A user reported an issue — look them up
supa-admin users:list -e prod | grep "user@example.com"

# Upload a new asset to storage
supa-admin storage:upload assets ./banner.png -t images/banner.png -e prod

# Deploy the updated edge function
supa-admin functions:deploy send-email -e prod
```

Every one of those commands is scriptable, composable, and logged.

## Conclusion

Building a custom admin CLI for Supabase is not about replacing the dashboard — it is about having the right tool for the right job. Dashboards are for exploring. CLIs are for operating. With `supa-admin`, you get a single binary that handles tables, rows, auth, storage, migrations, and edge functions across every environment your project runs in.

The full source is structured to be extensible. Need a `backups` command? Add a file, register it, and it inherits the environment system automatically. Need to integrate with Slack notifications or cron jobs? Pipe the output. That is the power of building on the terminal.

Start with the commands you use most, ship it as an internal tool, and grow it from there. Your future self, debugging a production issue at 2 AM, will thank you for it.
