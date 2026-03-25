#!/usr/bin/env node

'use strict';

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

// ANSI color codes
const colors = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  white: '\x1b[37m',
  bgRed: '\x1b[41m',
  bgGreen: '\x1b[42m',
};

// Check if terminal supports colors
const supportsColor = process.stdout.isTTY && process.env.NO_COLOR === undefined;

function c(code, text) {
  return supportsColor ? `${code}${text}${colors.reset}` : text;
}

function bold(text) { return c(colors.bold, text); }
function red(text) { return c(colors.red, text); }
function green(text) { return c(colors.green, text); }
function yellow(text) { return c(colors.yellow, text); }
function cyan(text) { return c(colors.cyan, text); }
function dim(text) { return c(colors.dim, text); }
function magenta(text) { return c(colors.magenta, text); }

// Parse CLI arguments
function parseArgs(argv) {
  const args = argv.slice(2);
  const opts = {
    projectPath: process.cwd(),
    tsconfig: null,
    strict: false,
    watch: false,
    json: false,
    help: false,
    version: false,
    noColor: false,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    switch (arg) {
      case '--help':
      case '-h':
        opts.help = true;
        break;
      case '--version':
      case '-v':
        opts.version = true;
        break;
      case '--strict':
        opts.strict = true;
        break;
      case '--watch':
      case '-w':
        opts.watch = true;
        break;
      case '--json':
        opts.json = true;
        break;
      case '--no-color':
        opts.noColor = true;
        break;
      case '--project':
      case '-p':
        opts.tsconfig = args[++i];
        break;
      default:
        if (!arg.startsWith('-')) {
          opts.projectPath = path.resolve(arg);
        } else if (arg.startsWith('--project=')) {
          opts.tsconfig = arg.split('=')[1];
        }
    }
  }

  return opts;
}

function showHelp() {
  console.log(`
${bold('ts-check-cli')} — TypeScript type checker with beautiful output

${bold('USAGE')}
  ts-check [path] [options]

${bold('ARGUMENTS')}
  path              Project directory to check (default: current directory)

${bold('OPTIONS')}
  -p, --project     Path to tsconfig.json (default: auto-detect)
  --strict          Enable strict mode (overrides tsconfig)
  -w, --watch       Watch mode — re-check on file changes
  --json            Output errors as JSON (for CI/tooling)
  --no-color        Disable colored output
  -h, --help        Show this help
  -v, --version     Show version

${bold('EXAMPLES')}
  ts-check                      Check current directory
  ts-check ./my-project         Check a specific project
  ts-check --strict             Type-check with strict mode
  ts-check --json               Output as JSON for CI
  ts-check -p tsconfig.prod.json  Use specific tsconfig
  ts-check --watch              Watch for changes

${bold('EXIT CODES')}
  0   No type errors
  1   Type errors found
  2   Tool/configuration error
`);
}

function showVersion() {
  const pkgPath = path.join(__dirname, 'package.json');
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    console.log(pkg.version);
  } catch {
    console.log('1.0.0');
  }
}

// Error line pattern from tsc output
// e.g. src/index.ts(10,5): error TS2304: Cannot find name 'foo'.
const TSC_ERROR_PATTERN = /^(.+?)\((\d+),(\d+)\): (error|warning|message) (TS\d+): (.+)$/;
// Also handle: src/index.ts:10:5 - error TS2304: Cannot find name 'foo'.
const TSC_ERROR_PATTERN2 = /^(.+?):(\d+):(\d+) - (error|warning|message) (TS\d+): (.+)$/;

function parseErrors(output) {
  const lines = output.split('\n');
  const errors = [];
  const fileMap = new Map();

  for (const line of lines) {
    let match = line.match(TSC_ERROR_PATTERN) || line.match(TSC_ERROR_PATTERN2);
    if (match) {
      const [, file, lineNum, col, severity, code, message] = match;
      const entry = {
        file: file.trim(),
        line: parseInt(lineNum, 10),
        col: parseInt(col, 10),
        severity,
        code,
        message: message.trim(),
      };
      errors.push(entry);

      if (!fileMap.has(entry.file)) {
        fileMap.set(entry.file, []);
      }
      fileMap.get(entry.file).push(entry);
    }
  }

  return { errors, fileMap };
}

function getFileSnippet(filePath, lineNum) {
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    const lines = content.split('\n');
    const idx = lineNum - 1;
    if (idx >= 0 && idx < lines.length) {
      return lines[idx];
    }
  } catch {
    // file not readable
  }
  return null;
}

function formatErrors(fileMap, projectPath) {
  const output = [];

  for (const [file, errs] of fileMap) {
    const relFile = path.relative(projectPath, file) || file;
    output.push('');
    output.push(bold(cyan(relFile)));

    for (const err of errs) {
      const locStr = dim(`${err.line}:${err.col}`);
      const sevColor = err.severity === 'error' ? red : yellow;
      const sevStr = sevColor(err.severity);
      const codeStr = dim(err.code);
      const msgStr = err.message;

      output.push(`  ${locStr}  ${sevStr}  ${msgStr}  ${codeStr}`);

      // Show source line context
      const snippet = getFileSnippet(file, err.line);
      if (snippet !== null) {
        const trimmed = snippet.trimEnd();
        output.push(`  ${dim('|')} ${dim(trimmed)}`);
        // Point to the column
        const pointer = ' '.repeat(err.col - 1 + 4) + red('^');
        output.push(`  ${dim('|')} ${pointer}`);
      }
    }
  }

  return output.join('\n');
}

function formatSummary(errors) {
  if (errors.length === 0) {
    return green(bold('✓ No type errors found!'));
  }

  const errorCount = errors.filter(e => e.severity === 'error').length;
  const warnCount = errors.filter(e => e.severity === 'warning').length;
  const fileCount = new Set(errors.map(e => e.file)).size;

  const parts = [];
  if (errorCount > 0) {
    parts.push(red(`${errorCount} error${errorCount !== 1 ? 's' : ''}`));
  }
  if (warnCount > 0) {
    parts.push(yellow(`${warnCount} warning${warnCount !== 1 ? 's' : ''}`));
  }

  return `\n${bold('Summary:')} ${parts.join(', ')} in ${bold(String(fileCount))} file${fileCount !== 1 ? 's' : ''}`;
}

function buildTscArgs(opts) {
  const args = ['tsc', '--noEmit'];

  if (opts.tsconfig) {
    args.push('--project', path.resolve(opts.tsconfig));
  } else {
    // Auto-detect tsconfig
    const tsconfigPath = path.join(opts.projectPath, 'tsconfig.json');
    if (fs.existsSync(tsconfigPath)) {
      args.push('--project', tsconfigPath);
    } else {
      // No tsconfig found — run with basic defaults
      args.push('--allowJs', '--checkJs');
    }
  }

  if (opts.strict) {
    args.push('--strict');
  }

  if (opts.watch) {
    args.push('--watch');
  }

  // Ensure we get the proper output format
  args.push('--pretty', 'false');

  return args;
}

function runTypeCheck(opts) {
  return new Promise((resolve, reject) => {
    const tscArgs = buildTscArgs(opts);
    const isWin = os.platform() === 'win32';
    const npxCmd = isWin ? 'npx.cmd' : 'npx';

    if (!opts.json) {
      if (!opts.watch) {
        process.stdout.write(dim('Running type check') + ' ' + dim('...') + '\n');
      } else {
        process.stdout.write(dim('Starting watch mode') + ' ' + dim('...') + '\n');
      }
    }

    const child = spawn(npxCmd, tscArgs, {
      cwd: opts.projectPath,
      stdio: ['inherit', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (data) => {
      stdout += data.toString();
      if (opts.watch) {
        // In watch mode, process output as it comes
        const chunk = data.toString();
        const { errors, fileMap } = parseErrors(chunk);
        if (errors.length > 0) {
          process.stdout.write(formatErrors(fileMap, opts.projectPath) + '\n');
          process.stdout.write(formatSummary(errors) + '\n\n');
        } else if (chunk.includes('Found 0 errors') || chunk.includes('No errors')) {
          process.stdout.write(green('✓ No type errors found!') + '\n');
        } else {
          process.stdout.write(dim(chunk));
        }
      }
    });

    child.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    child.on('close', (code) => {
      if (opts.watch) {
        // Watch mode: process manages itself
        resolve({ code: code || 0, stdout, stderr, errors: [], fileMap: new Map() });
        return;
      }

      const combinedOutput = stdout + stderr;
      const { errors, fileMap } = parseErrors(combinedOutput);

      resolve({ code, stdout, stderr, combinedOutput, errors, fileMap });
    });

    child.on('error', (err) => {
      if (err.code === 'ENOENT') {
        reject(new Error('npx not found. Please ensure Node.js is installed.'));
      } else {
        reject(err);
      }
    });

    // Forward SIGINT for watch mode
    process.on('SIGINT', () => {
      child.kill('SIGINT');
      process.exit(0);
    });
  });
}

async function main() {
  const opts = parseArgs(process.argv);

  if (opts.noColor) {
    // Disable colors globally
    Object.keys(colors).forEach(k => { colors[k] = ''; });
  }

  if (opts.help) {
    showHelp();
    process.exit(0);
  }

  if (opts.version) {
    showVersion();
    process.exit(0);
  }

  // Validate project path
  if (!fs.existsSync(opts.projectPath)) {
    console.error(red(`Error: Path does not exist: ${opts.projectPath}`));
    process.exit(2);
  }

  const startTime = Date.now();

  let result;
  try {
    result = await runTypeCheck(opts);
  } catch (err) {
    if (opts.json) {
      console.log(JSON.stringify({ success: false, error: err.message }));
    } else {
      console.error(red(`Error: ${err.message}`));
    }
    process.exit(2);
  }

  if (opts.watch) {
    // Watch mode handled inline — just exit cleanly
    process.exit(0);
  }

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);
  const { errors, fileMap } = result;

  if (opts.json) {
    const out = {
      success: errors.filter(e => e.severity === 'error').length === 0,
      errorCount: errors.filter(e => e.severity === 'error').length,
      warningCount: errors.filter(e => e.severity === 'warning').length,
      fileCount: fileMap.size,
      elapsedSeconds: parseFloat(elapsed),
      errors: errors.map(e => ({
        file: path.relative(opts.projectPath, e.file) || e.file,
        line: e.line,
        col: e.col,
        severity: e.severity,
        code: e.code,
        message: e.message,
      })),
    };
    console.log(JSON.stringify(out, null, 2));
    process.exit(out.success ? 0 : 1);
  }

  // Pretty output
  if (errors.length > 0) {
    process.stdout.write(formatErrors(fileMap, opts.projectPath) + '\n');
  }

  process.stdout.write(formatSummary(errors) + '\n');
  process.stdout.write(dim(`\nFinished in ${elapsed}s\n`));

  // Exit with error code if errors found
  const hasErrors = errors.some(e => e.severity === 'error');
  process.exit(hasErrors ? 1 : 0);
}

main().catch(err => {
  console.error(red(`Unexpected error: ${err.message}`));
  process.exit(2);
});
