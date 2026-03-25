# Building a CLI Tool That Manages Your Strapi Content from the Terminal

*Stop clicking through the admin panel for repetitive tasks. Build a command-line tool that talks to your Strapi backend, and unlock automation, CI/CD integration, and bulk operations that the dashboard was never designed to handle.*

---

If you have ever needed to update 200 blog posts to add a new field, migrate content between staging and production, or seed a fresh Strapi instance with test data, you already know why the admin panel is not always the right tool. The browser is great for authoring a single article. It is terrible for automation.

In this tutorial, we will build a fully functional CLI tool using Node.js and Commander.js that connects to any Strapi instance and performs CRUD operations, bulk import/export, media uploads, and multi-environment management — all from your terminal. By the end, you will have a tool you can drop into CI/CD pipelines, cron jobs, or your daily workflow.

## Why Manage Strapi from the CLI?

The Strapi admin panel is designed for content editors, not for automation. Here are the scenarios where a CLI tool becomes essential:

- **CI/CD pipelines**: Seed staging environments with test data on every deploy, or promote content from staging to production as part of a release workflow.
- **Bulk operations**: Import hundreds of entries from a CSV export, update a field across every entry in a collection, or delete stale content in batch.
- **Scripting and cron jobs**: Schedule content publishing, run nightly data validation, or trigger content syncs between systems.
- **Developer experience**: Query content types, inspect API responses, and debug schema issues without leaving the terminal.

The Strapi REST API makes all of this possible. The CLI just wraps it into something human-friendly.

## Strapi REST API Basics

Before we write any CLI code, let's understand what we are working with. Strapi exposes a REST API for every content type you create. If you have a collection type called `Article`, Strapi automatically provides these endpoints:

| Method | Endpoint | Action |
|--------|----------|--------|
| GET | `/api/articles` | List all articles |
| GET | `/api/articles/:id` | Get a single article |
| POST | `/api/articles` | Create an article |
| PUT | `/api/articles/:id` | Update an article |
| DELETE | `/api/articles/:id` | Delete an article |

Responses follow a consistent structure. A list response looks like this:

```json
{
  "data": [
    {
      "id": 1,
      "attributes": {
        "title": "Getting Started with Strapi",
        "slug": "getting-started-with-strapi",
        "content": "...",
        "publishedAt": "2026-03-15T10:00:00.000Z"
      }
    }
  ],
  "meta": {
    "pagination": { "page": 1, "pageSize": 25, "pageCount": 4, "total": 87 }
  }
}
```

Authentication uses API tokens. You generate these in the Strapi admin under Settings > API Tokens. The token goes into an `Authorization` header as a Bearer token.

## Project Setup

Let's scaffold the CLI. Create a new project and install the dependencies:

```bash
mkdir strapi-cli && cd strapi-cli
npm init -y
npm install commander chalk ora node-fetch@2 form-data csv-parse csv-stringify
```

Add this to your `package.json`:

```json
{
  "bin": {
    "strapi-cli": "./bin/cli.js"
  }
}
```

## The Core: API Client

Start with a reusable API client that handles authentication, base URL resolution, and error handling. Create `lib/client.js`:

```javascript
const fetch = require('node-fetch');

class StrapiClient {
  constructor(baseUrl, apiToken) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.apiToken = apiToken;
  }

  async request(endpoint, options = {}) {
    const url = `${this.baseUrl}/api${endpoint}`;
    const headers = {
      'Authorization': `Bearer ${this.apiToken}`,
      'Content-Type': 'application/json',
      ...options.headers,
    };

    const response = await fetch(url, { ...options, headers });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      const message = error?.error?.message || `HTTP ${response.status}`;
      throw new Error(`Strapi API error: ${message}`);
    }

    return response.json();
  }

  // Fetch all entries with automatic pagination
  async fetchAll(contentType, params = {}) {
    const entries = [];
    let page = 1;
    let pageCount = 1;

    while (page <= pageCount) {
      const query = new URLSearchParams({
        ...params,
        'pagination[page]': page,
        'pagination[pageSize]': 100,
      });

      const result = await this.request(`/${contentType}?${query}`);
      entries.push(...result.data);
      pageCount = result.meta.pagination.pageCount;
      page++;
    }

    return entries;
  }

  async create(contentType, data) {
    return this.request(`/${contentType}`, {
      method: 'POST',
      body: JSON.stringify({ data }),
    });
  }

  async update(contentType, id, data) {
    return this.request(`/${contentType}/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ data }),
    });
  }

  async delete(contentType, id) {
    return this.request(`/${contentType}/${id}`, {
      method: 'DELETE',
    });
  }
}

module.exports = StrapiClient;
```

The `fetchAll` method is critical. Strapi paginates responses by default, so any bulk operation needs to walk through every page. This method handles that automatically and returns a flat array.

## Building the CLI Entry Point

Create `bin/cli.js`:

```javascript
#!/usr/bin/env node
const { program } = require('commander');
const StrapiClient = require('../lib/client');

// Resolve configuration from env vars or flags
function getClient(options) {
  const baseUrl = options.url || process.env.STRAPI_URL || 'http://localhost:1337';
  const token = options.token || process.env.STRAPI_TOKEN;

  if (!token) {
    console.error('Error: API token required. Set STRAPI_TOKEN or use --token.');
    process.exit(1);
  }

  return new StrapiClient(baseUrl, token);
}

program
  .name('strapi-cli')
  .description('Manage Strapi content from the terminal')
  .version('1.0.0')
  .option('-u, --url <url>', 'Strapi base URL')
  .option('-t, --token <token>', 'API token');
```

This sets up the global options. Every subcommand can access `--url` and `--token`, but we default to environment variables so you do not have to pass them every time.

## CRUD Commands

Now wire up the core operations. Add these commands to `bin/cli.js`:

```javascript
// List entries
program
  .command('list <contentType>')
  .description('List all entries of a content type')
  .option('-f, --fields <fields>', 'Comma-separated fields to display')
  .option('--json', 'Output raw JSON')
  .action(async (contentType, opts) => {
    const client = getClient(program.opts());
    const entries = await client.fetchAll(contentType);

    if (opts.json) {
      console.log(JSON.stringify(entries, null, 2));
      return;
    }

    const fields = opts.fields ? opts.fields.split(',') : null;

    entries.forEach(entry => {
      const display = fields
        ? fields.map(f => `${f}: ${entry.attributes[f]}`).join(' | ')
        : `[${entry.id}] ${JSON.stringify(entry.attributes).slice(0, 120)}`;
      console.log(display);
    });

    console.log(`\nTotal: ${entries.length} entries`);
  });

// Get a single entry
program
  .command('get <contentType> <id>')
  .description('Get a single entry by ID')
  .action(async (contentType, id, opts) => {
    const client = getClient(program.opts());
    const result = await client.request(`/${contentType}/${id}`);
    console.log(JSON.stringify(result.data, null, 2));
  });

// Create an entry
program
  .command('create <contentType>')
  .description('Create a new entry')
  .requiredOption('-d, --data <json>', 'JSON data for the entry')
  .action(async (contentType, opts) => {
    const client = getClient(program.opts());
    const data = JSON.parse(opts.data);
    const result = await client.create(contentType, data);
    console.log(`Created entry with ID: ${result.data.id}`);
  });

// Update an entry
program
  .command('update <contentType> <id>')
  .description('Update an existing entry')
  .requiredOption('-d, --data <json>', 'JSON data to update')
  .action(async (contentType, id, opts) => {
    const client = getClient(program.opts());
    const data = JSON.parse(opts.data);
    const result = await client.update(contentType, id, data);
    console.log(`Updated entry ${result.data.id}`);
  });

// Delete an entry
program
  .command('delete <contentType> <id>')
  .description('Delete an entry')
  .option('--yes', 'Skip confirmation')
  .action(async (contentType, id, opts) => {
    const client = getClient(program.opts());

    if (!opts.yes) {
      const readline = require('readline');
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      const answer = await new Promise(r => rl.question(`Delete ${contentType}/${id}? (y/N) `, r));
      rl.close();
      if (answer.toLowerCase() !== 'y') return console.log('Cancelled.');
    }

    await client.delete(contentType, id);
    console.log(`Deleted ${contentType}/${id}`);
  });
```

Usage looks clean and intuitive:

```bash
# List all articles, showing title and status
strapi-cli list articles -f title,publishedAt

# Create a new article
strapi-cli create articles -d '{"title":"New Post","content":"Hello world","slug":"new-post"}'

# Update the title of article 42
strapi-cli update articles 42 -d '{"title":"Updated Title"}'

# Delete article 42 without confirmation prompt
strapi-cli delete articles 42 --yes
```

## Bulk Import and Export

This is where the CLI really earns its keep. Add import and export commands that handle JSON and CSV:

```javascript
const fs = require('fs');
const { parse } = require('csv-parse/sync');
const { stringify } = require('csv-stringify/sync');
const ora = require('ora');

// Export content to JSON or CSV
program
  .command('export <contentType>')
  .description('Export all entries to a file')
  .requiredOption('-o, --output <file>', 'Output file path')
  .option('--format <format>', 'json or csv', 'json')
  .action(async (contentType, opts) => {
    const client = getClient(program.opts());
    const spinner = ora(`Fetching all ${contentType}...`).start();

    const entries = await client.fetchAll(contentType);
    const flat = entries.map(e => ({ id: e.id, ...e.attributes }));

    spinner.text = `Writing ${flat.length} entries...`;

    if (opts.format === 'csv') {
      const csv = stringify(flat, { header: true });
      fs.writeFileSync(opts.output, csv);
    } else {
      fs.writeFileSync(opts.output, JSON.stringify(flat, null, 2));
    }

    spinner.succeed(`Exported ${flat.length} entries to ${opts.output}`);
  });

// Import content from JSON or CSV
program
  .command('import <contentType>')
  .description('Import entries from a file')
  .requiredOption('-i, --input <file>', 'Input file path')
  .option('--format <format>', 'json or csv', 'json')
  .option('--upsert', 'Update existing entries by ID instead of creating new ones')
  .action(async (contentType, opts) => {
    const client = getClient(program.opts());
    const raw = fs.readFileSync(opts.input, 'utf-8');

    let records;
    if (opts.format === 'csv') {
      records = parse(raw, { columns: true, skip_empty_lines: true });
    } else {
      records = JSON.parse(raw);
    }

    const spinner = ora(`Importing ${records.length} entries...`).start();
    let created = 0, updated = 0, failed = 0;

    for (const record of records) {
      try {
        const { id, ...data } = record;

        if (opts.upsert && id) {
          await client.update(contentType, id, data);
          updated++;
        } else {
          await client.create(contentType, data);
          created++;
        }

        spinner.text = `Progress: ${created + updated + failed}/${records.length}`;
      } catch (err) {
        failed++;
        console.error(`\nFailed to import record: ${err.message}`);
      }
    }

    spinner.succeed(`Done. Created: ${created}, Updated: ${updated}, Failed: ${failed}`);
  });
```

The `--upsert` flag on import is particularly useful. When you export from production, tweak the data, and import to staging, you want to update existing records rather than create duplicates. The CLI checks for an `id` field and routes to either `create` or `update` accordingly.

Example workflow for migrating content:

```bash
# Export from production
STRAPI_URL=https://cms.example.com strapi-cli export articles -o articles.json

# Import to staging with upsert
STRAPI_URL=http://staging.example.com strapi-cli import articles -i articles.json --upsert
```

## Media Upload from the Terminal

Strapi handles media through its Upload plugin, which expects multipart form data. Add a dedicated upload command:

```javascript
const FormData = require('form-data');
const path = require('path');

program
  .command('upload <filePath>')
  .description('Upload a media file to Strapi')
  .option('--ref <contentType>', 'Link to a content type')
  .option('--refId <id>', 'Link to a specific entry ID')
  .option('--field <field>', 'The field name to attach the file to')
  .action(async (filePath, opts) => {
    const { url, token } = program.opts();
    const baseUrl = (url || process.env.STRAPI_URL || 'http://localhost:1337').replace(/\/$/, '');
    const apiToken = token || process.env.STRAPI_TOKEN;

    const form = new FormData();
    form.append('files', fs.createReadStream(path.resolve(filePath)));

    if (opts.ref) form.append('ref', opts.ref);
    if (opts.refId) form.append('refId', opts.refId);
    if (opts.field) form.append('field', opts.field);

    const response = await fetch(`${baseUrl}/api/upload`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${apiToken}` },
      body: form,
    });

    const result = await response.json();

    if (!response.ok) {
      console.error('Upload failed:', result?.error?.message || response.statusText);
      process.exit(1);
    }

    console.log(`Uploaded: ${result[0].name} (ID: ${result[0].id})`);
    console.log(`URL: ${baseUrl}${result[0].url}`);
  });
```

Now you can upload images and attach them to entries in a single command:

```bash
# Upload a standalone image
strapi-cli upload ./hero-image.png

# Upload and attach to article 42's cover field
strapi-cli upload ./cover.jpg --ref articles --refId 42 --field cover
```

This is especially powerful in CI/CD. Imagine a pipeline that generates Open Graph images for blog posts and uploads them to Strapi automatically on every deploy.

## Environment Management

Real projects have multiple Strapi instances: local development, staging, and production. Rather than passing `--url` and `--token` every time, add environment profiles. Create a config file at `~/.strapi-cli.json`:

```json
{
  "environments": {
    "dev": {
      "url": "http://localhost:1337",
      "token": "your-dev-token"
    },
    "staging": {
      "url": "https://staging-cms.example.com",
      "token": "your-staging-token"
    },
    "prod": {
      "url": "https://cms.example.com",
      "token": "your-production-token"
    }
  },
  "default": "dev"
}
```

Then update `getClient` to resolve from this config:

```javascript
function getClient(options) {
  const configPath = path.join(require('os').homedir(), '.strapi-cli.json');
  let config = {};

  if (fs.existsSync(configPath)) {
    config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
  }

  const envName = options.env || config.default || 'dev';
  const env = config.environments?.[envName] || {};

  const baseUrl = options.url || env.url || process.env.STRAPI_URL || 'http://localhost:1337';
  const token = options.token || env.token || process.env.STRAPI_TOKEN;

  if (!token) {
    console.error('Error: API token required.');
    process.exit(1);
  }

  return new StrapiClient(baseUrl, token);
}
```

Add `--env` as a global option:

```javascript
program.option('-e, --env <environment>', 'Environment profile (dev/staging/prod)');
```

Now switching between environments is a single flag:

```bash
# List articles on staging
strapi-cli --env staging list articles

# Export from prod, import to staging
strapi-cli --env prod export articles -o articles.json
strapi-cli --env staging import articles -i articles.json --upsert
```

## Authentication and Token Security

API tokens should never be hardcoded or committed to version control. The CLI supports three resolution strategies, in priority order:

1. **Command-line flag**: `--token <token>` for one-off commands
2. **Environment variable**: `STRAPI_TOKEN` for CI/CD pipelines
3. **Config file**: `~/.strapi-cli.json` for local development

For CI/CD, set the token as a secret in your pipeline configuration:

```yaml
# GitHub Actions example
jobs:
  seed-content:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm install -g strapi-cli
      - run: strapi-cli import articles -i seed-data.json
        env:
          STRAPI_URL: ${{ secrets.STRAPI_STAGING_URL }}
          STRAPI_TOKEN: ${{ secrets.STRAPI_STAGING_TOKEN }}
```

Add a `config` subcommand so users can set up environments interactively:

```javascript
program
  .command('config')
  .description('Configure environment profiles')
  .option('--set <env>', 'Set or update an environment')
  .option('--url <url>', 'Strapi URL for the environment')
  .option('--token <token>', 'API token for the environment')
  .option('--default <env>', 'Set the default environment')
  .action((opts) => {
    const configPath = path.join(require('os').homedir(), '.strapi-cli.json');
    const config = fs.existsSync(configPath)
      ? JSON.parse(fs.readFileSync(configPath, 'utf-8'))
      : { environments: {}, default: 'dev' };

    if (opts.set) {
      config.environments[opts.set] = {
        url: opts.url || config.environments[opts.set]?.url,
        token: opts.token || config.environments[opts.set]?.token,
      };
      console.log(`Environment '${opts.set}' configured.`);
    }

    if (opts.default) {
      config.default = opts.default;
      console.log(`Default environment set to '${opts.default}'.`);
    }

    fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
  });
```

## Putting It All Together

Let's walk through a real-world scenario: you are migrating a blog from a legacy CMS to Strapi.

```bash
# Step 1: Configure your environments
strapi-cli config --set prod --url https://cms.example.com --token sk-xxx
strapi-cli config --default prod

# Step 2: Verify connectivity by listing content types
strapi-cli list articles --json | head -20

# Step 3: Import 500 articles from a CSV export of the old CMS
strapi-cli import articles -i legacy-export.csv --format csv

# Step 4: Bulk upload all images from a directory
for file in ./images/*.jpg; do
  strapi-cli upload "$file"
done

# Step 5: Export everything for backup
strapi-cli export articles -o backup-$(date +%Y%m%d).json
```

Five commands. Five hundred articles migrated. No clicking through forms, no browser tabs, no copy-paste errors.

## Conclusion

The Strapi admin panel is excellent for what it was designed to do: give content editors a visual interface for managing content. But developers live in the terminal, and automation lives in scripts. A CLI tool bridges that gap.

What we built here is not a toy example. It is a practical tool that handles the full content lifecycle: creating entries, querying data, bulk importing and exporting, uploading media, and managing multiple environments. The entire codebase is under 300 lines of JavaScript, and every command maps directly to a Strapi REST API call.

The real power is not any single command. It is the composability. Once content management is a CLI operation, it becomes a building block. You can pipe it into other tools, schedule it with cron, trigger it from CI/CD, or chain it into larger automation workflows. That is what the terminal is for.

---

*The source code for this CLI tool is available on [GitHub](https://github.com/chengyixu/strapi-cli). Install it globally with `npm install -g strapi-content-cli` and start managing your Strapi content from the terminal today.*
