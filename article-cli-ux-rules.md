# The 12 Rules of Great CLI UX: Lessons from Building 30 Developer Tools

Command-line interfaces are having a renaissance. With the rise of developer tooling, infrastructure-as-code, and AI-assisted workflows, more developers than ever are building CLI tools. But most of them ship with terrible UX.

Over the past year, I've built and published over 30 npm CLI tools — everything from GitHub bounty scanners to web scrapers to README generators. Along the way, I've distilled my hard-won lessons into 12 rules that separate forgettable CLIs from tools developers actually enjoy using.

These aren't theoretical guidelines. Every rule comes with real code examples from production tools. Whether you're building your first CLI or your fiftieth, these principles will make your tool feel polished, professional, and genuinely pleasant to use.

---

## Rule 1: Fail Fast with Helpful Error Messages

The single biggest differentiator between amateur and professional CLIs is error handling. When something goes wrong, your tool should tell the user exactly what happened, why it happened, and what to do about it.

Bad error messages make users feel stupid. Good error messages make users feel supported.

```javascript
// Bad: cryptic, unhelpful
function loadConfig(path) {
  const data = fs.readFileSync(path);
  return JSON.parse(data);
}
// Throws: "ENOENT: no such file or directory" or "Unexpected token"

// Good: contextual, actionable
function loadConfig(path) {
  if (!fs.existsSync(path)) {
    console.error(`Error: Config file not found at ${path}`);
    console.error(`\nTo create one, run:\n  ${bin} init`);
    console.error(`Or specify a custom path:\n  ${bin} --config ./my-config.json`);
    process.exit(1);
  }

  try {
    const data = fs.readFileSync(path, 'utf8');
    return JSON.parse(data);
  } catch (err) {
    if (err instanceof SyntaxError) {
      console.error(`Error: Invalid JSON in ${path}`);
      console.error(`  ${err.message}`);
      console.error(`\nTip: Validate your config at https://jsonlint.com`);
      process.exit(1);
    }
    throw err;
  }
}
```

The pattern is simple: **what went wrong**, **where it went wrong**, and **how to fix it**. I include this three-part structure in every error message across all my tools. In `ghbounty`, when a GitHub API call fails due to rate limiting, the error message includes the exact time the rate limit resets and suggests using a `GITHUB_TOKEN` to increase the limit.

Fail fast, too. Don't let your tool churn through half its work before discovering the config file is malformed on line 3. Validate inputs upfront, before doing any real work.

---

## Rule 2: Support `--help` and `--version` Everywhere

This sounds obvious, but a shocking number of CLI tools either omit `--help` entirely or produce output that reads like an API reference dump. Your help text is the front door of your tool. It should be scannable, example-driven, and organized.

```javascript
import { Command } from 'commander';

const program = new Command();

program
  .name('websnap')
  .description('Capture clean, readable snapshots of any webpage')
  .version('2.1.0', '-v, --version')
  .argument('<url>', 'URL to capture')
  .option('-o, --output <file>', 'output file path', 'snapshot.md')
  .option('-f, --format <type>', 'output format (md, txt, json)', 'md')
  .option('--no-images', 'strip image references')
  .option('--timeout <ms>', 'request timeout in milliseconds', '10000')
  .addHelpText('after', `
Examples:
  $ websnap https://example.com
  $ websnap https://example.com -f json -o page.json
  $ websnap https://example.com --no-images | head -50
  $ cat urls.txt | xargs -I {} websnap {} -o {}.md
`);
```

The key elements: a one-line description that explains what the tool does (not how it works), grouped options with sensible defaults shown inline, and concrete examples at the bottom. The examples matter more than the option descriptions — developers learn by pattern matching.

For `--version`, always use semantic versioning and make sure it actually matches what's in `package.json`. I use Commander's built-in version flag, which pulls directly from the package metadata, so they can never drift apart.

---

## Rule 3: Use Exit Codes Correctly

Exit codes are the invisible API of your CLI. Every script, CI pipeline, and shell conditional depends on them. Get them wrong and you break automation silently.

```javascript
// The three exit codes every CLI needs:
const EXIT = {
  SUCCESS: 0,    // everything worked
  ERROR: 1,      // runtime error (network failure, invalid data)
  MISUSE: 2      // user error (bad arguments, missing required flags)
};

// Validate arguments early — exit 2 for misuse
if (!args.url && !args.file) {
  console.error('Error: Must provide either a URL or --file flag');
  console.error('Run `pricemon --help` for usage');
  process.exit(EXIT.MISUSE);
}

// Runtime errors — exit 1
try {
  const prices = await fetchPrices(args.url);
  console.log(JSON.stringify(prices, null, 2));
  process.exit(EXIT.SUCCESS);
} catch (err) {
  console.error(`Failed to fetch prices: ${err.message}`);
  process.exit(EXIT.ERROR);
}
```

The distinction between exit code 1 and 2 matters for scripting. Exit 2 means "the user invoked this wrong" — the fix is to change the command. Exit 1 means "something went wrong at runtime" — retrying might help. CI systems, `set -e` scripts, and Makefiles all depend on this contract.

In `repo-readme-gen`, I also use exit code 0 when the tool succeeds but produces no output (e.g., the repo already has an up-to-date README). This is correct — the operation succeeded, even if there was nothing to do. Never exit non-zero just because output is empty.

---

## Rule 4: Output Machine-Readable Formats

Your CLI will be used in pipelines. Plan for it from day one by supporting structured output formats.

```javascript
function outputResults(results, format) {
  switch (format) {
    case 'json':
      // Machine-readable JSON, one object
      console.log(JSON.stringify(results, null, 2));
      break;

    case 'jsonl':
      // Newline-delimited JSON — perfect for streaming/jq
      results.forEach(r => console.log(JSON.stringify(r)));
      break;

    case 'csv':
      // Headers + rows
      const headers = Object.keys(results[0]);
      console.log(headers.join(','));
      results.forEach(r => {
        console.log(headers.map(h => csvEscape(r[h])).join(','));
      });
      break;

    case 'tsv':
      // Tab-separated — pastes cleanly into spreadsheets
      const cols = Object.keys(results[0]);
      console.log(cols.join('\t'));
      results.forEach(r => {
        console.log(cols.map(c => String(r[c] ?? '')).join('\t'));
      });
      break;

    default:
      // Human-readable table
      console.table(results);
  }
}
```

In `ghbounty`, the `--json` flag is the most-used feature after the default output. People pipe bounty results into `jq` to filter by reward amount, into spreadsheets for tracking, and into other scripts for automated proposal submission. The JSONL format is particularly useful for large result sets because it can be processed line by line without loading everything into memory.

A practical tip: default to human-readable output, and always put structured formats behind explicit flags. Nobody wants raw JSON dumped to their terminal when they're just exploring.

---

## Rule 5: Respect `NO_COLOR` and `TERM` Environment Variables

Color in CLI output is great — until it's not. ANSI color codes wreak havoc in log files, CI output, and piped commands. The `NO_COLOR` standard (no-color.org) exists to solve this, and respecting it is table stakes for a well-behaved CLI.

```javascript
import chalk from 'chalk';

// Respect NO_COLOR standard and detect non-interactive terminals
const useColor = !process.env.NO_COLOR
  && process.env.TERM !== 'dumb'
  && process.stdout.isTTY;

// Configure chalk (v5+ respects NO_COLOR automatically,
// but explicit control is better)
const color = useColor ? chalk : {
  red: s => s,
  green: s => s,
  yellow: s => s,
  blue: s => s,
  bold: s => s,
  dim: s => s,
};

// Now use `color` instead of `chalk` everywhere
console.log(color.green('✓') + ' Build succeeded');
console.log(color.red('✗') + ` ${errors.length} errors found`);
console.log(color.dim(`Completed in ${elapsed}ms`));
```

There are three conditions to check: the `NO_COLOR` environment variable (if set to any value, disable color), the `TERM` variable (if set to `dumb`, disable color), and whether stdout is a TTY (if piped to another command or a file, disable color).

Chalk v5+ handles `NO_COLOR` automatically, but I still wrap it because I want consistent behavior across all my tools, including the `TERM` and TTY checks. In `devpitch`, this means the colorful formatted output looks great in the terminal but degrades gracefully when piped into `less` or redirected to a file.

---

## Rule 6: Show Progress for Long Operations

Any operation that takes more than about one second needs a progress indicator. Silence makes users wonder if the tool is frozen.

```javascript
import ora from 'ora';
import cliProgress from 'cli-progress';

// For indeterminate operations (network requests, processing)
async function fetchWithSpinner(url) {
  const spinner = ora('Fetching page content...').start();
  try {
    const result = await fetch(url);
    spinner.succeed(`Fetched ${url}`);
    return result;
  } catch (err) {
    spinner.fail(`Failed to fetch ${url}`);
    throw err;
  }
}

// For determinate operations (processing N items)
async function processFiles(files) {
  const bar = new cliProgress.SingleBar({
    format: 'Processing |{bar}| {percentage}% | {value}/{total} files',
    hideCursor: true,
  });

  bar.start(files.length, 0);
  for (const file of files) {
    await processFile(file);
    bar.increment();
  }
  bar.stop();
}
```

Use spinners for operations where you don't know the total (API calls, web scraping). Use progress bars when you know the total count (processing N files, scanning N repos). In `websnap-reader`, the spinner updates its text as it moves through stages: "Connecting...", "Downloading page...", "Extracting content...", "Writing output...". This gives users confidence that work is happening even when the network is slow.

Critical detail: progress indicators must write to stderr, not stdout. If someone pipes your tool's output, the progress bar should not contaminate the data stream. Both `ora` and `cli-progress` write to stderr by default — but if you're building your own, use `process.stderr.write()`.

---

## Rule 7: Support stdin Piping and Composition

The Unix philosophy is about composing small tools. Your CLI should play nicely in pipelines by accepting input from stdin when no file argument is provided.

```javascript
import { createInterface } from 'readline';

async function getInput(fileArg) {
  // If a file argument was provided, read the file
  if (fileArg) {
    return fs.readFileSync(fileArg, 'utf8');
  }

  // If stdin is being piped, read from it
  if (!process.stdin.isTTY) {
    const chunks = [];
    for await (const chunk of process.stdin) {
      chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString('utf8');
  }

  // Neither file nor pipe — show usage hint
  console.error('Error: No input provided.');
  console.error('Usage:');
  console.error('  websnap <url>');
  console.error('  cat urls.txt | websnap --batch');
  process.exit(2);
}
```

This pattern unlocks powerful compositions:

```bash
# Pipe URLs from a file
cat urls.txt | websnap --batch -f json > results.json

# Chain tools together
ghbounty scan --json | jq '.[] | select(.reward > 100)' | devpitch generate

# Use with xargs for parallelism
cat repos.txt | xargs -P4 -I{} repo-readme-gen {}
```

The `!process.stdin.isTTY` check is essential. Without it, your tool would hang indefinitely waiting for stdin input when the user just forgot to pass a file argument. With it, you can detect whether data is actually being piped in and show a helpful error otherwise.

---

## Rule 8: Provide Sensible Defaults (Zero-Config When Possible)

The best CLI tools work on the first try with zero configuration. Every required flag is a barrier to adoption. Every config file is a reason to pick a simpler alternative.

```javascript
function resolveConfig(args) {
  return {
    // Detect from environment when possible
    token: args.token
      || process.env.GITHUB_TOKEN
      || process.env.GH_TOKEN,

    // Smart defaults based on context
    output: args.output
      || (process.stdout.isTTY ? 'table' : 'json'),

    // Use current directory context
    repo: args.repo
      || detectGitRepo(),

    // Reasonable numeric defaults
    timeout: args.timeout || 10000,
    retries: args.retries ?? 3,
    concurrency: args.concurrency || Math.min(os.cpus().length, 4),
  };
}

function detectGitRepo() {
  try {
    const remote = execSync('git remote get-url origin', {
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'ignore'],
    }).trim();
    const match = remote.match(/github\.com[:/](.+?)(?:\.git)?$/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}
```

In `repo-readme-gen`, the tool auto-detects the current Git repository, reads the existing README, analyzes the codebase structure, and generates an updated README — all with zero arguments. You just type `repo-readme-gen` and it works. The magic is in the cascade: explicit arguments override environment variables, which override auto-detected values, which override hardcoded defaults.

Notice the output format default: if stdout is a terminal, default to a human-friendly table; if stdout is piped, default to JSON. This single heuristic eliminates the need for users to remember to pass `--json` in scripts.

---

## Rule 9: Confirm Destructive Actions

Any operation that deletes data, overwrites files, or makes irreversible changes should require confirmation — unless the user has explicitly opted in with a flag.

```javascript
import { createInterface } from 'readline';

async function confirm(message, defaultYes = false) {
  // Skip confirmation in non-interactive mode or with --yes flag
  if (!process.stdin.isTTY || args.yes || args.force) {
    return true;
  }

  const rl = createInterface({
    input: process.stdin,
    output: process.stderr, // Write prompt to stderr
  });

  const suffix = defaultYes ? '[Y/n]' : '[y/N]';
  return new Promise(resolve => {
    rl.question(`${message} ${suffix} `, answer => {
      rl.close();
      const normalized = answer.trim().toLowerCase();
      if (normalized === '') resolve(defaultYes);
      else resolve(normalized === 'y' || normalized === 'yes');
    });
  });
}

// Usage
async function overwriteFile(path, content) {
  if (fs.existsSync(path)) {
    const ok = await confirm(
      `File ${path} already exists. Overwrite?`
    );
    if (!ok) {
      console.error('Aborted.');
      process.exit(0); // Exit 0 — user chose to stop, not an error
    }
  }
  fs.writeFileSync(path, content);
  console.error(`Wrote ${path}`);
}
```

The `--yes` or `--force` flag is crucial for scripting. Without it, your tool becomes unusable in CI/CD pipelines and automated workflows. When `stdin` isn't a TTY (meaning the tool is running non-interactively), skip confirmations automatically — there's nobody there to answer.

Note the exit code: when a user declines a confirmation, exit with code 0. The user made a deliberate choice — that's not an error. Reserve non-zero exit codes for actual failures.

---

## Rule 10: Support Verbose and Quiet Modes

Different contexts require different amounts of output. Interactive exploration wants rich feedback. Scripts want minimal noise. Debugging wants everything.

```javascript
const LOG_LEVELS = { quiet: 0, normal: 1, verbose: 2, debug: 3 };

function createLogger(level) {
  return {
    debug: (...args) => {
      if (level >= LOG_LEVELS.debug) {
        console.error('[DEBUG]', ...args);
      }
    },
    info: (...args) => {
      if (level >= LOG_LEVELS.verbose) {
        console.error('[INFO]', ...args);
      }
    },
    log: (...args) => {
      if (level >= LOG_LEVELS.normal) {
        console.error(...args);
      }
    },
    warn: (...args) => {
      if (level >= LOG_LEVELS.normal) {
        console.error('[WARN]', ...args);
      }
    },
    error: (...args) => {
      // Errors always print, even in quiet mode
      console.error('[ERROR]', ...args);
    },
  };
}

// Parse level from flags
function getLogLevel(args) {
  if (args.debug) return LOG_LEVELS.debug;
  if (args.verbose || args.v) return LOG_LEVELS.verbose;
  if (args.quiet || args.q) return LOG_LEVELS.quiet;
  return LOG_LEVELS.normal;
}
```

In `pricemon`, verbose mode logs every HTTP request, response status, and cache hit/miss. Normal mode just shows the price results. Quiet mode only outputs data (no status messages). Debug mode dumps request headers, response bodies, and timing information.

The `-v` shorthand for verbose is a nearly universal convention — use it. Some tools support stacking (`-vv` for debug, `-vvv` for trace), but I've found a simple three-tier system (quiet/normal/verbose) covers 99% of use cases without overcomplicating the interface.

---

## Rule 11: Write to stderr for Status, stdout for Data

This is the rule that most CLIs get wrong, and it causes the most subtle bugs. The principle is simple: stdout is for data that another program might consume. stderr is for everything else — progress indicators, status messages, warnings, prompts.

```javascript
// WRONG: status messages on stdout contaminate piped data
console.log('Fetching data...');           // goes to stdout
console.log(JSON.stringify(results));       // goes to stdout
// Result: piped output contains "Fetching data..." mixed with JSON

// RIGHT: status to stderr, data to stdout
console.error('Fetching data...');          // goes to stderr
console.log(JSON.stringify(results));       // goes to stdout
// Result: piped output is clean JSON; status shows in terminal
```

Here's a real-world pattern from `websnap-reader`:

```javascript
async function capture(url, options) {
  // All status messages → stderr (visible in terminal, invisible in pipes)
  process.stderr.write(`Capturing ${url}...\n`);

  const content = await extractContent(url);
  process.stderr.write(`Extracted ${content.length} characters\n`);

  const formatted = formatOutput(content, options.format);
  process.stderr.write(`Done.\n`);

  // Only the actual data → stdout
  process.stdout.write(formatted);
}
```

This means `websnap https://example.com > page.md` produces a clean Markdown file while the user still sees progress in their terminal. The status messages flow to stderr, which the terminal displays but the redirect ignores. Without this separation, the output file would contain "Capturing..." and "Done." mixed in with the actual content.

---

## Rule 12: Make Commands Memorable and Composable

The final rule is about the interface design itself. Good CLI names and subcommand structures follow patterns that developers already know.

```javascript
// Use verb-noun patterns that match Git's conventions
program
  .command('scan')
  .description('Scan for open bounties')
  .action(handleScan);

program
  .command('list')
  .description('List tracked bounties')
  .action(handleList);

program
  .command('submit <bounty-id>')
  .description('Submit a proposal for a bounty')
  .action(handleSubmit);

program
  .command('status [bounty-id]')
  .description('Check bounty/proposal status')
  .action(handleStatus);
```

Naming principles that work:

- **Use common verbs**: `list`, `get`, `create`, `delete`, `update`, `show`, `search`, `init`. Developers already know these from Git, Docker, kubectl, and npm.
- **Be consistent**: if one command uses `delete`, don't make another use `remove`. Pick one and stick with it.
- **Make the common case short**: `ghbounty scan` not `ghbounty scan-bounties`. The tool name already provides context.
- **Use positional arguments for required inputs**: `websnap <url>`, not `websnap --url <url>`. Flags are for options, not core inputs.
- **Support aliases for common operations**: `ls` for `list`, `rm` for `remove`, `s` for `status`.

```javascript
program
  .command('list')
  .alias('ls')
  .description('List all tracked items');

program
  .command('remove')
  .alias('rm')
  .description('Remove a tracked item');
```

Composability also means your tool should do one thing well and integrate with the ecosystem. `ghbounty` doesn't have a built-in filtering system — it outputs JSON that you can filter with `jq`. `websnap` doesn't have a built-in diff feature — it outputs text that you can diff with `diff`. Don't rebuild the Unix toolbox inside your CLI.

---

## Putting It All Together

Here's a minimal boilerplate that incorporates all 12 rules:

```javascript
#!/usr/bin/env node
import { Command } from 'commander';
import ora from 'ora';
import { readFileSync } from 'fs';

const pkg = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8')
);

const program = new Command()
  .name(pkg.name)
  .description(pkg.description)
  .version(pkg.version)                        // Rule 2
  .option('-o, --output <format>', 'output format', 'table')
  .option('-v, --verbose', 'verbose output')    // Rule 10
  .option('-q, --quiet', 'suppress status messages')
  .option('--json', 'output as JSON')           // Rule 4
  .option('--yes', 'skip confirmations')        // Rule 9
  .argument('[input]', 'input file or URL');

program.parse();
const opts = program.opts();

// Rule 5: Respect NO_COLOR
const isTTY = process.stdout.isTTY;
const noColor = !!process.env.NO_COLOR || process.env.TERM === 'dumb';

// Rule 8: Sensible defaults
const format = opts.json ? 'json' : (isTTY ? opts.output : 'json');

// Rule 7: Support stdin piping
const input = program.args[0] || (!process.stdin.isTTY ? await readStdin() : null);

if (!input) {
  console.error('Error: No input provided.');  // Rule 1: Helpful error
  console.error(`Run \`${pkg.name} --help\` for usage.`);
  process.exit(2);                              // Rule 3: Exit code 2 for misuse
}

// Rule 6: Progress indicator
const spinner = opts.quiet ? null : ora('Processing...').start();

try {
  const result = await doWork(input);
  spinner?.succeed('Done');                     // Rule 11: spinner writes to stderr
  console.log(formatResult(result, format));    // Rule 11: data to stdout
  process.exit(0);                              // Rule 3: Exit 0 on success
} catch (err) {
  spinner?.fail('Failed');
  console.error(err.message);                   // Rule 1: Helpful error
  if (opts.verbose) console.error(err.stack);   // Rule 10: Verbose shows stack
  process.exit(1);                              // Rule 3: Exit 1 on error
}
```

That's about 50 lines of setup code, and it handles all 12 rules. Copy it. Adapt it. Make it yours.

---

## The Meta-Rule

If there's a thirteenth rule hiding behind the other twelve, it's this: **respect the developer's time**. Every one of these rules is really about removing friction. Helpful errors save debugging time. Sensible defaults save configuration time. Machine-readable output saves parsing time. Progress indicators save "is this thing frozen?" time.

The command line isn't going anywhere. As AI tools, cloud infrastructure, and developer platforms continue to grow, CLIs remain the universal interface that ties everything together. A well-crafted CLI tool isn't just functional — it's a joy to use. And in a world overflowing with mediocre tools, joy is a competitive advantage.

Build CLIs that respect your users. Follow these 12 rules, and your tools will be the ones developers reach for again and again.
