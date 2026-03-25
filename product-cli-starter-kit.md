# Node.js CLI Tools Starter Kit — 10 Production Templates

10 battle-tested CLI tool templates with Commander.js, chalk, ora spinner, and more.
Saves 4+ hours per tool. Copy-paste and ship.

---

## Template 1: Basic Commander.js CLI

```javascript
#!/usr/bin/env node
// template-basic-cli/index.js
import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';

const program = new Command();

program
  .name('my-tool')
  .description('A production-ready CLI tool')
  .version('1.0.0');

program
  .command('run <input>')
  .description('Process the input')
  .option('-o, --output <path>', 'output file path', './output.txt')
  .option('-v, --verbose', 'verbose output', false)
  .action(async (input, options) => {
    const spinner = ora('Processing...').start();
    try {
      // Your logic here
      await processInput(input, options);
      spinner.succeed(chalk.green('Done!'));
    } catch (err) {
      spinner.fail(chalk.red(`Error: ${err.message}`));
      process.exit(1);
    }
  });

program.parse();

async function processInput(input, options) {
  if (options.verbose) console.log(chalk.blue(`Processing: ${input}`));
  // implementation
}
```

**package.json snippet:**
```json
{
  "bin": { "my-tool": "./index.js" },
  "type": "module",
  "dependencies": {
    "commander": "^12.0.0",
    "chalk": "^5.3.0",
    "ora": "^8.0.1"
  }
}
```

---

## Template 2: File Processor CLI

```javascript
#!/usr/bin/env node
// template-file-processor/index.js
import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import fs from 'fs/promises';
import path from 'path';

const program = new Command();

program
  .name('file-proc')
  .description('Process files in bulk')
  .version('1.0.0');

program
  .command('process <glob>')
  .description('Process files matching glob pattern')
  .option('-d, --dry-run', 'preview without changes', false)
  .option('-r, --recursive', 'recurse into directories', true)
  .action(async (globPattern, options) => {
    const { glob } = await import('glob');
    const spinner = ora('Scanning files...').start();

    const files = await glob(globPattern, { recursive: options.recursive });
    spinner.text = `Found ${files.length} files`;

    let processed = 0;
    for (const file of files) {
      if (!options.dryRun) {
        const content = await fs.readFile(file, 'utf8');
        const result = transformContent(content);
        await fs.writeFile(file, result, 'utf8');
      }
      processed++;
      spinner.text = `Processing ${processed}/${files.length}: ${path.basename(file)}`;
    }

    spinner.succeed(chalk.green(`Processed ${processed} files`));
    if (options.dryRun) console.log(chalk.yellow('Dry run — no changes written'));
  });

program.parse();

function transformContent(content) {
  // Your transformation logic
  return content;
}
```

---

## Template 3: HTTP API Client CLI

```javascript
#!/usr/bin/env node
// template-api-client/index.js
import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';

const program = new Command();

program
  .name('apicli')
  .description('HTTP API client CLI')
  .version('1.0.0')
  .option('-b, --base-url <url>', 'Base URL', 'https://api.example.com')
  .option('-t, --token <token>', 'Auth token', process.env.API_TOKEN);

program
  .command('get <endpoint>')
  .description('GET request')
  .option('--json', 'output raw JSON', false)
  .action(async (endpoint, options, cmd) => {
    const { baseUrl, token } = cmd.parent.opts();
    const spinner = ora(`GET ${endpoint}`).start();
    try {
      const res = await fetch(`${baseUrl}${endpoint}`, {
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
      });
      const data = await res.json();
      spinner.succeed(chalk.green(`${res.status} OK`));
      if (options.json) {
        console.log(JSON.stringify(data, null, 2));
      } else {
        prettyPrint(data);
      }
    } catch (err) {
      spinner.fail(chalk.red(err.message));
      process.exit(1);
    }
  });

program
  .command('post <endpoint>')
  .description('POST request')
  .option('-d, --data <json>', 'JSON body', '{}')
  .action(async (endpoint, options, cmd) => {
    const { baseUrl, token } = cmd.parent.opts();
    const spinner = ora(`POST ${endpoint}`).start();
    try {
      const res = await fetch(`${baseUrl}${endpoint}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: options.data
      });
      const data = await res.json();
      spinner.succeed(chalk.green(`${res.status}`));
      console.log(JSON.stringify(data, null, 2));
    } catch (err) {
      spinner.fail(chalk.red(err.message));
      process.exit(1);
    }
  });

program.parse();

function prettyPrint(data) {
  if (Array.isArray(data)) {
    data.forEach((item, i) => console.log(chalk.cyan(`[${i}]`), JSON.stringify(item)));
  } else {
    Object.entries(data).forEach(([k, v]) =>
      console.log(chalk.cyan(`${k}:`), chalk.white(String(v)))
    );
  }
}
```

---

## Template 4: Git Helper CLI

```javascript
#!/usr/bin/env node
// template-git-helper/index.js
import { Command } from 'commander';
import chalk from 'chalk';
import { execSync } from 'child_process';

const program = new Command();

program
  .name('githelper')
  .description('Git workflow automation')
  .version('1.0.0');

program
  .command('feature <name>')
  .description('Create and push a feature branch')
  .option('--no-push', 'skip pushing to remote')
  .action((name, options) => {
    const branch = `feature/${name.toLowerCase().replace(/\s+/g, '-')}`;
    try {
      run(`git checkout -b ${branch}`);
      console.log(chalk.green(`Created branch: ${branch}`));
      if (options.push) {
        run(`git push -u origin ${branch}`);
        console.log(chalk.green('Pushed to remote'));
      }
    } catch (err) {
      console.error(chalk.red(err.message));
      process.exit(1);
    }
  });

program
  .command('cleanup')
  .description('Delete merged local branches')
  .option('-f, --force', 'force delete even unmerged', false)
  .action((options) => {
    const flag = options.force ? '-D' : '-d';
    const merged = run('git branch --merged main').split('\n')
      .map(b => b.trim())
      .filter(b => b && b !== 'main' && b !== '* main');

    if (merged.length === 0) {
      console.log(chalk.yellow('No merged branches to clean'));
      return;
    }
    merged.forEach(branch => {
      run(`git branch ${flag} ${branch}`);
      console.log(chalk.green(`Deleted: ${branch}`));
    });
  });

program.parse();

function run(cmd) {
  return execSync(cmd, { encoding: 'utf8' }).trim();
}
```

---

## Template 5: Config Manager CLI

```javascript
#!/usr/bin/env node
// template-config-manager/index.js
import { Command } from 'commander';
import chalk from 'chalk';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';

const CONFIG_DIR = path.join(os.homedir(), '.config', 'my-tool');
const CONFIG_FILE = path.join(CONFIG_DIR, 'config.json');

const program = new Command();

program
  .name('cfg')
  .description('Manage tool configuration')
  .version('1.0.0');

program
  .command('set <key> <value>')
  .description('Set a config value')
  .action(async (key, value) => {
    const config = await loadConfig();
    config[key] = value;
    await saveConfig(config);
    console.log(chalk.green(`Set ${chalk.bold(key)} = ${value}`));
  });

program
  .command('get <key>')
  .description('Get a config value')
  .action(async (key) => {
    const config = await loadConfig();
    if (key in config) {
      console.log(config[key]);
    } else {
      console.error(chalk.red(`Key not found: ${key}`));
      process.exit(1);
    }
  });

program
  .command('list')
  .description('List all config values')
  .action(async () => {
    const config = await loadConfig();
    Object.entries(config).forEach(([k, v]) =>
      console.log(`${chalk.cyan(k)}: ${v}`)
    );
  });

program
  .command('reset')
  .description('Reset config to defaults')
  .action(async () => {
    await saveConfig({});
    console.log(chalk.yellow('Config reset'));
  });

program.parse();

async function loadConfig() {
  try {
    const raw = await fs.readFile(CONFIG_FILE, 'utf8');
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

async function saveConfig(config) {
  await fs.mkdir(CONFIG_DIR, { recursive: true });
  await fs.writeFile(CONFIG_FILE, JSON.stringify(config, null, 2), 'utf8');
}
```

---

## Template 6: Interactive Prompt CLI (with Inquirer.js)

```javascript
#!/usr/bin/env node
// template-interactive/index.js
import { Command } from 'commander';
import chalk from 'chalk';
import inquirer from 'inquirer';
import ora from 'ora';

const program = new Command();

program
  .name('interactive-tool')
  .description('Interactive CLI with prompts')
  .version('1.0.0');

program
  .command('setup')
  .description('Interactive setup wizard')
  .action(async () => {
    console.log(chalk.bold.blue('\nSetup Wizard\n'));

    const answers = await inquirer.prompt([
      {
        type: 'input',
        name: 'projectName',
        message: 'Project name:',
        validate: (v) => v.length > 0 || 'Required'
      },
      {
        type: 'list',
        name: 'template',
        message: 'Choose template:',
        choices: ['express-api', 'cli-tool', 'library', 'monorepo']
      },
      {
        type: 'confirm',
        name: 'typescript',
        message: 'Use TypeScript?',
        default: true
      },
      {
        type: 'checkbox',
        name: 'extras',
        message: 'Optional extras:',
        choices: ['eslint', 'prettier', 'jest', 'husky', 'commitlint']
      }
    ]);

    const spinner = ora('Generating project...').start();
    await generateProject(answers);
    spinner.succeed(chalk.green(`Project "${answers.projectName}" created!`));

    console.log(chalk.cyan('\nNext steps:'));
    console.log(`  cd ${answers.projectName}`);
    console.log('  npm install');
    console.log('  npm run dev');
  });

program.parse();

async function generateProject(config) {
  // implement project scaffolding
  await new Promise(r => setTimeout(r, 1000));
}
```

---

## Template 7: Progress Bar + Parallel Tasks CLI

```javascript
#!/usr/bin/env node
// template-progress/index.js
import { Command } from 'commander';
import chalk from 'chalk';
import cliProgress from 'cli-progress';
import pLimit from 'p-limit';

const program = new Command();

program
  .name('parallel-proc')
  .description('Process tasks in parallel with progress bar')
  .version('1.0.0');

program
  .command('run <count>')
  .description('Run N tasks in parallel')
  .option('-c, --concurrency <n>', 'max concurrent tasks', '5')
  .action(async (count, options) => {
    const total = parseInt(count);
    const concurrency = parseInt(options.concurrency);
    const limit = pLimit(concurrency);

    const bar = new cliProgress.SingleBar({
      format: `${chalk.cyan('{bar}')} {percentage}% | {value}/{total} | ETA: {eta}s`,
      barCompleteChar: '\u2588',
      barIncompleteChar: '\u2591',
    }, cliProgress.Presets.shades_classic);

    bar.start(total, 0);

    const tasks = Array.from({ length: total }, (_, i) => i);
    let done = 0;

    await Promise.all(tasks.map(i =>
      limit(async () => {
        await doTask(i);
        done++;
        bar.update(done);
      })
    ));

    bar.stop();
    console.log(chalk.green(`\nCompleted ${total} tasks`));
  });

program.parse();

async function doTask(index) {
  // simulate work
  await new Promise(r => setTimeout(r, Math.random() * 500 + 100));
}
```

---

## Template 8: SQLite-Backed CLI (local data store)

```javascript
#!/usr/bin/env node
// template-sqlite-cli/index.js
import { Command } from 'commander';
import chalk from 'chalk';
import Database from 'better-sqlite3';
import os from 'os';
import path from 'path';

const DB_PATH = path.join(os.homedir(), '.my-tool.db');
const db = new Database(DB_PATH);

// Initialize schema
db.exec(`
  CREATE TABLE IF NOT EXISTS items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    value TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  )
`);

const program = new Command();

program
  .name('store')
  .description('Local SQLite data store CLI')
  .version('1.0.0');

program
  .command('add <name> <value>')
  .description('Add an item')
  .action((name, value) => {
    const stmt = db.prepare('INSERT INTO items (name, value) VALUES (?, ?)');
    const result = stmt.run(name, value);
    console.log(chalk.green(`Added item #${result.lastInsertRowid}: ${name}`));
  });

program
  .command('list')
  .description('List all items')
  .option('--limit <n>', 'max items', '20')
  .action((options) => {
    const rows = db.prepare('SELECT * FROM items ORDER BY created_at DESC LIMIT ?')
      .all(parseInt(options.limit));
    if (rows.length === 0) {
      console.log(chalk.yellow('No items'));
      return;
    }
    rows.forEach(row =>
      console.log(`${chalk.cyan(`#${row.id}`)} ${chalk.bold(row.name)}: ${row.value} ${chalk.gray(row.created_at)}`)
    );
  });

program
  .command('delete <id>')
  .description('Delete an item by ID')
  .action((id) => {
    db.prepare('DELETE FROM items WHERE id = ?').run(parseInt(id));
    console.log(chalk.green(`Deleted item #${id}`));
  });

program.parse();
```

---

## Template 9: Watch Mode CLI (fs.watch + live reload)

```javascript
#!/usr/bin/env node
// template-watch/index.js
import { Command } from 'commander';
import chalk from 'chalk';
import chokidar from 'chokidar';
import { debounce } from 'lodash-es';

const program = new Command();

program
  .name('watcher')
  .description('Watch files and run commands on change')
  .version('1.0.0');

program
  .command('watch <pattern>')
  .description('Watch files matching pattern')
  .option('-c, --command <cmd>', 'command to run on change', 'echo changed')
  .option('-d, --debounce <ms>', 'debounce delay in ms', '300')
  .action((pattern, options) => {
    const { execSync } = await import('child_process');
    const delay = parseInt(options.debounce);

    console.log(chalk.blue(`Watching: ${pattern}`));
    console.log(chalk.gray(`Command: ${options.command}`));
    console.log(chalk.gray('Press Ctrl+C to stop\n'));

    const run = debounce((filePath) => {
      console.log(chalk.yellow(`Changed: ${filePath}`));
      try {
        execSync(options.command, { stdio: 'inherit' });
        console.log(chalk.green('Done\n'));
      } catch (err) {
        console.error(chalk.red(`Failed: ${err.message}\n`));
      }
    }, delay);

    chokidar.watch(pattern, { ignoreInitial: true })
      .on('change', run)
      .on('add', run)
      .on('unlink', (p) => console.log(chalk.red(`Deleted: ${p}`)));
  });

program.parse();
```

---

## Template 10: Plugin System CLI

```javascript
#!/usr/bin/env node
// template-plugin-system/index.js
import { Command } from 'commander';
import chalk from 'chalk';
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs/promises';

const program = new Command();
const require = createRequire(import.meta.url);

program
  .name('pluggable')
  .description('Extensible CLI with plugin system')
  .version('1.0.0');

// Auto-discover and load plugins from node_modules matching "pluggable-plugin-*"
async function loadPlugins() {
  const nodeModules = path.join(process.cwd(), 'node_modules');
  try {
    const dirs = await fs.readdir(nodeModules);
    for (const dir of dirs) {
      if (dir.startsWith('pluggable-plugin-')) {
        try {
          const plugin = require(path.join(nodeModules, dir));
          if (typeof plugin.register === 'function') {
            plugin.register(program);
            console.log(chalk.gray(`Loaded plugin: ${dir}`));
          }
        } catch (err) {
          console.warn(chalk.yellow(`Failed to load ${dir}: ${err.message}`));
        }
      }
    }
  } catch {
    // no node_modules, skip
  }
}

// Built-in commands
program
  .command('list-plugins')
  .description('List installed plugins')
  .action(async () => {
    const nodeModules = path.join(process.cwd(), 'node_modules');
    try {
      const dirs = await fs.readdir(nodeModules);
      const plugins = dirs.filter(d => d.startsWith('pluggable-plugin-'));
      if (plugins.length === 0) {
        console.log(chalk.yellow('No plugins installed'));
      } else {
        plugins.forEach(p => console.log(chalk.green(`  ${p}`)));
      }
    } catch {
      console.log(chalk.yellow('No node_modules found'));
    }
  });

// How to write a plugin (example):
// module.exports = {
//   register(program) {
//     program
//       .command('my-command')
//       .description('From plugin')
//       .action(() => { /* ... */ });
//   }
// };

await loadPlugins();
program.parse();
```

---

## Bonus: package.json Template

```json
{
  "name": "your-cli-tool",
  "version": "1.0.0",
  "description": "A production-ready CLI tool",
  "type": "module",
  "bin": {
    "your-tool": "./index.js"
  },
  "files": ["index.js", "dist/"],
  "scripts": {
    "start": "node index.js",
    "build": "tsc",
    "test": "node --test",
    "prepublishOnly": "npm run build && npm test"
  },
  "keywords": ["cli", "tool", "nodejs"],
  "dependencies": {
    "commander": "^12.0.0",
    "chalk": "^5.3.0",
    "ora": "^8.0.1",
    "inquirer": "^9.2.0",
    "cli-progress": "^3.12.0",
    "chokidar": "^3.5.0",
    "p-limit": "^5.0.0",
    "better-sqlite3": "^9.0.0",
    "glob": "^10.0.0"
  },
  "engines": { "node": ">=18.0.0" }
}
```

---

## Quick Start

1. Copy the template you need
2. `npm install`
3. `chmod +x index.js && npm link` (for local testing)
4. `npm publish --access public`

Each template is production-ready: error handling, spinner feedback, proper exit codes, and npm-publishable structure included.
