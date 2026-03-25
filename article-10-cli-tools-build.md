# 10 CLI Tools Every JavaScript Developer Should Build (and How)

The terminal is where developers live. We run builds, check logs, manage git, deploy code — all from a blinking cursor. Yet most of us treat the CLI as someone else's domain. We install tools but never build them.

That's a mistake. Building CLI tools in Node.js is one of the fastest ways to level up as a developer. You learn about process management, file systems, networking, and user experience — all in a context where shipping is trivial (`npm publish` and you're done).

In this article, I'll walk you through 10 CLI tools that solve real problems JavaScript developers face daily. For each, I'll explain why it matters, show you the core implementation in roughly 20 lines of code, and link to a working npm package you can install right now. By the end, you'll have a roadmap for building your own developer toolkit.

Let's build.

---

## 1. Git Log Visualizer — See Commit History Beautifully

### Why Build It

`git log` is powerful but ugly. The default output is a wall of text that makes it hard to spot patterns — who's committing, when, and how often. A visual git log tool transforms this data into something you can actually read at a glance.

### Core Implementation

```javascript
#!/usr/bin/env node
import { execSync } from 'child_process';
import chalk from 'chalk';

const format = '--pretty=format:%h|%an|%ar|%s';
const logs = execSync(`git log ${format} -20`, { encoding: 'utf-8' });

const colors = {};
const palette = [chalk.cyan, chalk.yellow, chalk.green, chalk.magenta, chalk.blue];
let colorIdx = 0;

logs.trim().split('\n').forEach(line => {
  const [hash, author, date, message] = line.split('|');
  if (!colors[author]) colors[author] = palette[colorIdx++ % palette.length];
  const colorFn = colors[author];

  console.log(
    `${chalk.gray(hash)} ${colorFn(author.padEnd(15))} ${chalk.dim(date.padEnd(18))} ${message}`
  );
});
```

### How It Works

We shell out to `git log` with a custom format string that separates fields with pipes. Each author gets a persistent color, so you can visually scan who did what. The `chalk` library handles terminal coloring. This is the foundation — from here you can add branch graphs, date grouping, or statistics.

The key insight: `git log` already has incredible formatting options via `--pretty=format`. Your CLI tool is really just a presentation layer on top of git's own data.

**Try it:** [gitlog-viz on npm](https://www.npmjs.com/package/gitlog-viz)

---

## 2. Dependency Auditor — Check for Vulnerabilities and Outdated Packages

### Why Build It

`npm audit` exists, but it's noisy and doesn't combine vulnerability checks with outdated-package analysis. A custom dependency auditor gives you a single command that answers: "Is my project safe and up to date?"

### Core Implementation

```javascript
#!/usr/bin/env node
import { execSync } from 'child_process';
import { readFileSync } from 'fs';

const pkg = JSON.parse(readFileSync('package.json', 'utf-8'));
const deps = { ...pkg.dependencies, ...pkg.devDependencies };

console.log(`Scanning ${Object.keys(deps).length} dependencies...\n`);

for (const [name, current] of Object.entries(deps)) {
  try {
    const latest = execSync(`npm view ${name} version`, { encoding: 'utf-8' }).trim();
    const cleanCurrent = current.replace(/[\^~]/, '');
    const status = cleanCurrent === latest ? '✓' : '⚠ UPDATE';
    const color = status === '✓' ? '\x1b[32m' : '\x1b[33m';
    console.log(`${color}${status}\x1b[0m ${name.padEnd(30)} ${cleanCurrent.padEnd(10)} → ${latest}`);
  } catch {
    console.log(`\x1b[31m✗ ERR\x1b[0m ${name.padEnd(30)} Could not fetch info`);
  }
}

try {
  const audit = execSync('npm audit --json 2>/dev/null', { encoding: 'utf-8' });
  const result = JSON.parse(audit);
  const vulns = result.metadata?.vulnerabilities || {};
  console.log(`\nVulnerabilities: ${vulns.high || 0} high, ${vulns.moderate || 0} moderate, ${vulns.low || 0} low`);
} catch { console.log('\nAudit check completed.'); }
```

### How It Works

We read `package.json` directly, iterate over every dependency, and compare installed versions against the npm registry's latest. Then we run `npm audit --json` to get vulnerability data in a parseable format. The result is a single-screen summary of your project's dependency health.

Building this teaches you about the npm registry API, semantic versioning, and how to present tabular data in the terminal.

**Try it:** [depcheck-ai on npm](https://www.npmjs.com/package/depcheck-ai)

---

## 3. Port Scanner — Find What's Running on Localhost

### Why Build It

"Port 3000 is already in use." Every developer has seen this error. A port scanner tells you exactly what's running where, so you can kill zombie processes or pick a free port without guessing.

### Core Implementation

```javascript
#!/usr/bin/env node
import net from 'net';

const ports = [3000, 3001, 4200, 5000, 5173, 5174, 8000, 8080, 8888, 9000];
console.log('Scanning common dev ports...\n');

async function checkPort(port) {
  return new Promise(resolve => {
    const socket = new net.Socket();
    socket.setTimeout(200);
    socket.on('connect', () => { socket.destroy(); resolve({ port, open: true }); });
    socket.on('timeout', () => { socket.destroy(); resolve({ port, open: false }); });
    socket.on('error', () => resolve({ port, open: false }));
    socket.connect(port, '127.0.0.1');
  });
}

(async () => {
  const results = await Promise.all(ports.map(checkPort));
  results.forEach(({ port, open }) => {
    const icon = open ? '\x1b[31m● OPEN  \x1b[0m' : '\x1b[32m○ FREE  \x1b[0m';
    console.log(`${icon} :${port}`);
  });
  const openCount = results.filter(r => r.open).length;
  console.log(`\n${openCount} ports in use, ${ports.length - openCount} available`);
})();
```

### How It Works

We use Node's `net` module to attempt TCP connections on common development ports. If the connection succeeds, something is listening. If it times out or errors, the port is free. Running all checks with `Promise.all` makes it fast — the whole scan finishes in under a second.

This is a fantastic project for learning about TCP networking, async patterns, and the `net` module that most JavaScript developers never touch directly.

**Try it:** [port-scanner on npm](https://www.npmjs.com/package/port-scanner)

---

## 4. JSON Differ — Compare API Responses or Config Files

### Why Build It

When debugging APIs, you often need to compare two responses. When reviewing config changes, you need to see exactly what moved. A JSON diff tool shows structural differences, not just text differences — it understands that `{"a":1,"b":2}` and `{"b":2,"a":1}` are identical.

### Core Implementation

```javascript
#!/usr/bin/env node
import { readFileSync } from 'fs';

function diff(a, b, path = '') {
  const changes = [];
  const allKeys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);

  for (const key of allKeys) {
    const fullPath = path ? `${path}.${key}` : key;
    if (!(key in a)) { changes.push({ path: fullPath, type: 'added', value: b[key] }); }
    else if (!(key in b)) { changes.push({ path: fullPath, type: 'removed', value: a[key] }); }
    else if (typeof a[key] === 'object' && typeof b[key] === 'object' && a[key] && b[key]) {
      changes.push(...diff(a[key], b[key], fullPath));
    } else if (a[key] !== b[key]) {
      changes.push({ path: fullPath, type: 'changed', from: a[key], to: b[key] });
    }
  }
  return changes;
}

const [,, fileA, fileB] = process.argv;
const a = JSON.parse(readFileSync(fileA, 'utf-8'));
const b = JSON.parse(readFileSync(fileB, 'utf-8'));
const changes = diff(a, b);

if (changes.length === 0) { console.log('No differences found.'); }
else { changes.forEach(c => {
  const color = c.type === 'added' ? '\x1b[32m+' : c.type === 'removed' ? '\x1b[31m-' : '\x1b[33m~';
  console.log(`${color} ${c.path}\x1b[0m`, c.type === 'changed' ? `${c.from} → ${c.to}` : JSON.stringify(c.value));
}); }
```

### How It Works

The `diff` function recursively walks two objects, collecting keys from both. For each key, it checks whether it was added, removed, or changed. Nested objects get recursively compared, building up a dot-notation path like `config.database.host`. The output uses color coding — green for additions, red for removals, yellow for changes.

This teaches you recursive tree walking, one of the most important patterns in programming.

**Try it:** [json-diff on npm](https://www.npmjs.com/package/json-diff)

---

## 5. ENV Validator — Catch Missing Environment Variables Before Deploy

### Why Build It

Missing environment variables cause runtime crashes in production. An ENV validator reads your `.env.example` file (or a schema) and verifies that every required variable is set before your app starts. Catch the error at build time, not at 3 AM.

### Core Implementation

```javascript
#!/usr/bin/env node
import { readFileSync, existsSync } from 'fs';

const envFile = existsSync('.env') ? readFileSync('.env', 'utf-8') : '';
const exampleFile = existsSync('.env.example') ? readFileSync('.env.example', 'utf-8') : '';

function parseEnv(content) {
  const vars = {};
  content.split('\n').forEach(line => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const [key] = trimmed.split('=');
    vars[key.trim()] = true;
  });
  return vars;
}

const required = parseEnv(exampleFile);
const actual = { ...parseEnv(envFile), ...Object.fromEntries(
  Object.keys(process.env).map(k => [k, true])
)};

let missing = 0;
for (const key of Object.keys(required)) {
  if (!actual[key]) {
    console.log(`\x1b[31m✗ MISSING\x1b[0m ${key}`);
    missing++;
  } else {
    console.log(`\x1b[32m✓ SET    \x1b[0m ${key}`);
  }
}

console.log(`\n${missing ? `${missing} missing variable(s) — fix before deploying!` : 'All variables set.'}`);
process.exit(missing ? 1 : 0);
```

### How It Works

We treat `.env.example` as the source of truth for required variables. The tool parses both files, extracts variable names, and checks each required key against what's actually available (combining `.env` values with `process.env`). The exit code is non-zero when variables are missing, so you can use this in CI pipelines.

This is a deceptively simple tool that prevents real production incidents. The parsing logic teaches you about file formats, and the exit code handling teaches you about CLI conventions.

**Try it:** [envguard on npm](https://www.npmjs.com/package/envguard)

---

## 6. README Scorer — Grade Your Documentation Quality

### Why Build It

A project's README is its front door. A bad README means no one uses your tool, no matter how good it is. A README scorer analyzes your documentation and tells you what's missing — installation instructions, examples, badges, license, contributing guidelines.

### Core Implementation

```javascript
#!/usr/bin/env node
import { readFileSync, existsSync } from 'fs';

if (!existsSync('README.md')) { console.log('No README.md found!'); process.exit(1); }
const readme = readFileSync('README.md', 'utf-8');
const lower = readme.toLowerCase();

const checks = [
  { name: 'Has title (H1)',          pass: /^# .+/m.test(readme),           weight: 10 },
  { name: 'Has description',         pass: readme.length > 200,              weight: 10 },
  { name: 'Installation section',    pass: lower.includes('install'),        weight: 15 },
  { name: 'Usage / examples',        pass: lower.includes('usage') || lower.includes('example'), weight: 15 },
  { name: 'Code blocks',             pass: readme.includes('```'),           weight: 10 },
  { name: 'API / options documented', pass: lower.includes('api') || lower.includes('options'), weight: 10 },
  { name: 'License mentioned',       pass: lower.includes('license'),        weight: 10 },
  { name: 'Badges present',          pass: readme.includes('!['),            weight: 5 },
  { name: 'Contributing section',    pass: lower.includes('contribut'),      weight: 5 },
  { name: 'Table of contents',       pass: lower.includes('table of contents') || (readme.match(/^## /gm) || []).length > 3, weight: 10 },
];

let score = 0;
checks.forEach(({ name, pass, weight }) => {
  score += pass ? weight : 0;
  const icon = pass ? '\x1b[32m✓\x1b[0m' : '\x1b[31m✗\x1b[0m';
  console.log(`${icon} ${name} (${weight} pts)`);
});

const grade = score >= 90 ? 'A' : score >= 70 ? 'B' : score >= 50 ? 'C' : 'D';
console.log(`\nScore: ${score}/100 (Grade: ${grade})`);
```

### How It Works

We define a weighted checklist of documentation qualities. Each check is a simple regex or string search. The weights reflect importance — installation and usage matter more than badges. The final score is a percentage, mapped to letter grades.

This is a great introduction to building linting tools. The pattern of "define rules, run checks, aggregate scores" applies to code linters, accessibility checkers, SEO analyzers, and dozens of other tools.

**Try it:** [readme-score on npm](https://www.npmjs.com/package/readme-score)

---

## 7. HTTP Client — Test APIs Without Leaving the Terminal

### Why Build It

Postman is heavy. `curl` syntax is hostile. A Node.js HTTP client gives you a clean interface for testing APIs with automatic JSON formatting, header display, and timing — all from the terminal where you're already working.

### Core Implementation

```javascript
#!/usr/bin/env node
const [,, method = 'GET', url, body] = process.argv;
if (!url) { console.log('Usage: httpc GET https://api.example.com'); process.exit(1); }

const start = Date.now();
const options = {
  method: method.toUpperCase(),
  headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
};
if (body) options.body = body;

fetch(url, options)
  .then(async res => {
    const elapsed = Date.now() - start;
    const statusColor = res.ok ? '\x1b[32m' : '\x1b[31m';
    console.log(`${statusColor}${res.status} ${res.statusText}\x1b[0m  ${elapsed}ms\n`);

    res.headers.forEach((val, key) => console.log(`\x1b[36m${key}:\x1b[0m ${val}`));
    console.log('');

    const text = await res.text();
    try { console.log(JSON.stringify(JSON.parse(text), null, 2)); }
    catch { console.log(text); }
  })
  .catch(err => console.error(`\x1b[31mError:\x1b[0m ${err.message}`));
```

### How It Works

We use Node's built-in `fetch` (available since Node 18) to make HTTP requests. The response is timed, status-colored, and the body is pretty-printed if it's JSON. This is functionally equivalent to `curl` for most API testing but with readable output by default.

Building an HTTP client teaches you about the fetch API, HTTP methods, headers, response parsing, and error handling — all skills that transfer directly to frontend and backend development.

**Try it:** [httpc on npm](https://www.npmjs.com/package/httpc)

---

## 8. Changelog Generator — Auto-Create Changelogs from Commits

### Why Build It

Writing changelogs by hand is tedious and error-prone. A changelog generator reads your git history, groups commits by type (features, fixes, chores), and outputs formatted markdown. If you follow conventional commits, the tool is nearly magical.

### Core Implementation

```javascript
#!/usr/bin/env node
import { execSync } from 'child_process';

const lastTag = execSync('git describe --tags --abbrev=0 2>/dev/null || echo ""', { encoding: 'utf-8' }).trim();
const range = lastTag ? `${lastTag}..HEAD` : 'HEAD';
const logs = execSync(`git log ${range} --pretty=format:"%s|%h|%an" --no-merges`, { encoding: 'utf-8' });

const categories = { feat: [], fix: [], docs: [], refactor: [], chore: [], other: [] };

logs.trim().split('\n').filter(Boolean).forEach(line => {
  const [message, hash, author] = line.split('|');
  const match = message.match(/^(\w+)(?:\(.+?\))?:\s*(.+)/);
  const type = match && categories[match[1]] ? match[1] : 'other';
  const desc = match ? match[2] : message;
  categories[type].push({ desc, hash, author });
});

const labels = { feat: 'Features', fix: 'Bug Fixes', docs: 'Documentation',
                 refactor: 'Refactoring', chore: 'Chores', other: 'Other' };
const date = new Date().toISOString().split('T')[0];
console.log(`# Changelog — ${date}\n`);

for (const [type, items] of Object.entries(categories)) {
  if (items.length === 0) continue;
  console.log(`## ${labels[type]}\n`);
  items.forEach(({ desc, hash }) => console.log(`- ${desc} (\`${hash}\`)`));
  console.log('');
}
```

### How It Works

We find the last git tag (if any) and get all commits since then. Each commit message is parsed for conventional commit prefixes (`feat:`, `fix:`, etc.) and sorted into categories. The output is clean markdown ready to paste into a CHANGELOG.md file.

This tool teaches you about git's plumbing, regex parsing, and the conventional commits specification — a standard that makes automation possible.

**Try it:** [changelog-gen on npm](https://www.npmjs.com/package/changelog-gen)

---

## 9. Token Counter — Estimate LLM API Costs Before Sending

### Why Build It

LLM API calls cost money. Before sending a 50,000-token prompt to GPT-4, you want to know what it'll cost. A token counter estimates the token count for any text input, giving you cost projections for popular models. No more surprise bills.

### Core Implementation

```javascript
#!/usr/bin/env node
import { readFileSync } from 'fs';

const input = process.argv[2]
  ? readFileSync(process.argv[2], 'utf-8')
  : await new Promise(r => { let d = ''; process.stdin.on('data', c => d += c); process.stdin.on('end', () => r(d)); });

// Approximate tokenization: ~4 chars per token for English text (GPT-style)
const charCount = input.length;
const wordCount = input.split(/\s+/).filter(Boolean).length;
const tokenEstimate = Math.ceil(charCount / 4);

const pricing = [
  { model: 'GPT-4o',           input: 2.50, output: 10.00 },
  { model: 'GPT-4 Turbo',      input: 10.00, output: 30.00 },
  { model: 'Claude 3.5 Sonnet', input: 3.00, output: 15.00 },
  { model: 'Claude 3 Opus',    input: 15.00, output: 75.00 },
  { model: 'Gemini 1.5 Pro',   input: 3.50, output: 10.50 },
];

console.log(`Characters: ${charCount.toLocaleString()}`);
console.log(`Words:      ${wordCount.toLocaleString()}`);
console.log(`Tokens:     ~${tokenEstimate.toLocaleString()} (estimated)\n`);
console.log('Estimated input cost per model:');

pricing.forEach(({ model, input: price }) => {
  const cost = (tokenEstimate / 1_000_000) * price;
  console.log(`  ${model.padEnd(20)} $${cost.toFixed(4)}`);
});
```

### How It Works

We read text from a file argument or stdin, count characters and words, and estimate tokens using the ~4 characters/token heuristic (which is surprisingly accurate for English text with GPT-style tokenizers). Then we multiply by current per-million-token pricing for popular models.

For production accuracy, you'd integrate `tiktoken` or a similar tokenizer library. But the approximation is useful for quick estimates, and the tool demonstrates reading from both files and stdin — a pattern every CLI tool should support.

**Try it:** [tokcount on npm](https://www.npmjs.com/package/tokcount)

---

## 10. File Watcher — Auto-Run Commands on File Changes

### Why Build It

Hot reload exists in most frameworks, but what about running tests when a file changes? Or rebuilding assets? Or restarting a script? A generic file watcher runs any command you specify whenever files matching a pattern change. It's `nodemon` generalized.

### Core Implementation

```javascript
#!/usr/bin/env node
import { watch } from 'fs';
import { execSync } from 'child_process';
import { resolve } from 'path';

const [,, glob = '.', command = 'echo "changed: $FILE"'] = process.argv;
const dir = resolve(glob);
let debounce = null;

console.log(`Watching: ${dir}`);
console.log(`Command: ${command}\n`);

watch(dir, { recursive: true }, (event, filename) => {
  if (!filename || filename.includes('node_modules') || filename.startsWith('.git')) return;
  clearTimeout(debounce);

  debounce = setTimeout(() => {
    const cmd = command.replace('$FILE', filename);
    console.log(`\x1b[36m[${new Date().toLocaleTimeString()}]\x1b[0m ${event}: ${filename}`);
    try {
      const output = execSync(cmd, { encoding: 'utf-8', timeout: 10000 });
      if (output.trim()) console.log(output);
    } catch (err) {
      console.error(`\x1b[31mCommand failed:\x1b[0m ${err.message}`);
    }
  }, 100);
});

process.on('SIGINT', () => { console.log('\nStopped watching.'); process.exit(0); });
```

### How It Works

Node's `fs.watch` monitors a directory recursively for changes. When a file changes, we debounce (wait 100ms to avoid duplicate events), substitute the filename into the command template, and execute it. The `$FILE` placeholder lets users reference the changed file in their command.

Building a file watcher teaches you about file system events, debouncing, process management, and signal handling. These are foundational concepts for tools like webpack, Vite, and every dev server you've ever used.

**Try it:** [filewatch on npm](https://www.npmjs.com/package/filewatch)

---

## The Patterns Behind Every CLI Tool

After building these 10 tools, patterns emerge that apply to every CLI tool you'll ever write:

### 1. Input Flexibility

Accept data from arguments, files, and stdin. The `token-counter` example demonstrates this — users should be able to run `tokcount file.txt` or `cat file.txt | tokcount`. Never force a single input method.

### 2. Output for Humans and Machines

Use colors and formatting when stdout is a terminal, but output plain text (or JSON with `--json`) when piped. Check `process.stdout.isTTY` to switch modes. This makes your tool composable with other CLI tools.

### 3. Exit Codes Matter

Return `0` for success, non-zero for failure. The ENV validator uses this to integrate with CI pipelines. A tool that always returns `0` is a tool that can't be automated.

### 4. Debounce and Defend

File watchers need debouncing. Network tools need timeouts. Process spawners need error handling. Defensive coding isn't optional in CLI tools — a hanging process or uncaught exception means a frustrated developer closing their terminal.

### 5. The 20-Line Core

Every tool in this list has a core implementation around 20 lines. The rest is edge cases, formatting, and developer experience. Start with the core, ship it, then iterate. A working 20-line script is more valuable than a planned 2000-line project.

## Getting Started

Pick one tool from this list — whichever solves a problem you actually have — and build it today. Here's the quickest path:

```bash
mkdir my-cli-tool && cd my-cli-tool
npm init -y
```

Add `"type": "module"` and a `"bin"` field to your `package.json`, write your script, add a shebang (`#!/usr/bin/env node`), and run `npm link` to test it locally. When it works, `npm publish` and you've shipped a real open-source tool.

The tools in this article are building blocks. Combine the port scanner with the HTTP client and you have a local service discovery tool. Merge the ENV validator with the file watcher and you have continuous configuration monitoring. The composability of CLI tools is their superpower.

Stop installing tools. Start building them.

---

*Wilson Xu is a JavaScript developer and open-source contributor who has published over a dozen CLI tools on npm. Find them at [github.com/chengyixu](https://github.com/chengyixu).*
