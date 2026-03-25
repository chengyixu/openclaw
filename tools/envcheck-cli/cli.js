#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

// ─── Helpers ──────────────────────────────────────────────────────────────────

function parseArgs(argv) {
  const args = argv.slice(2);
  const opts = {
    require: [],
    file: null,
    type: 'string',
    min: null,
    max: null,
    values: null,
    output: 'text',
    prefix: null,
    help: false,
    version: false,
  };

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--help' || a === '-h') { opts.help = true; continue; }
    if (a === '--version' || a === '-v') { opts.version = true; continue; }
    if (a === '--require' || a === '-r') {
      const val = args[++i] || '';
      opts.require = val.split(',').map(s => s.trim()).filter(Boolean);
      continue;
    }
    if (a === '--file' || a === '-f') { opts.file = args[++i]; continue; }
    if (a === '--type' || a === '-t') { opts.type = args[++i] || 'string'; continue; }
    if (a === '--min') { opts.min = Number(args[++i]); continue; }
    if (a === '--max') { opts.max = Number(args[++i]); continue; }
    if (a === '--values') { opts.values = (args[++i] || '').split(',').map(s => s.trim()); continue; }
    if (a === '--output' || a === '-o') { opts.output = args[++i] || 'text'; continue; }
    if (a === '--prefix') { opts.prefix = args[++i]; continue; }
  }
  return opts;
}

function printHelp() {
  console.log(`
envcheck-cli — Validate required environment variables before app startup

USAGE
  envcheck [options]

OPTIONS
  --require, -r <vars>      Comma-separated list of required var names
  --file,    -f <path>      Read var names from a .env / .env.example file
  --type,    -t <type>      Validate value type (string|url|number|email|boolean|json)
  --min <n>                 Minimum value / length (numbers or strings)
  --max <n>                 Maximum value / length
  --values <a,b,c>          Allowed values (enum check)
  --prefix <PREFIX_>        Validate all env vars that start with PREFIX_
  --output, -o <fmt>        Output format: text (default) | json
  --help,    -h             Show this help
  --version, -v             Show version

EXAMPLES
  envcheck --require DATABASE_URL,JWT_SECRET,PORT
  envcheck --file .env.example
  envcheck --require DATABASE_URL --type url
  envcheck --require PORT --type number --min 1024 --max 65535
  envcheck --require EMAIL --type email
  envcheck --require NODE_ENV --values "development,staging,production"
  envcheck --output json

NPM SCRIPTS
  "scripts": {
    "prestart": "envcheck --require DATABASE_URL,JWT_SECRET,REDIS_URL"
  }
`);
}

// ─── Type validators ──────────────────────────────────────────────────────────

function validateType(name, value, type, opts) {
  const errors = [];

  switch (type) {
    case 'url': {
      try {
        const u = new URL(value);
        if (!['http:', 'https:'].includes(u.protocol)) {
          errors.push(`${name} must be an http or https URL (got protocol "${u.protocol}")`);
        }
      } catch {
        errors.push(`${name} is not a valid URL (got "${value}")`);
      }
      break;
    }
    case 'number': {
      const n = Number(value);
      if (isNaN(n)) {
        errors.push(`${name} must be a number (got "${value}")`);
      } else {
        if (opts.min !== null && n < opts.min) {
          errors.push(`${name} must be >= ${opts.min} (got ${n})`);
        }
        if (opts.max !== null && n > opts.max) {
          errors.push(`${name} must be <= ${opts.max} (got ${n})`);
        }
      }
      break;
    }
    case 'email': {
      // RFC-5321 simplified check
      const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRe.test(value)) {
        errors.push(`${name} is not a valid email address (got "${value}")`);
      }
      break;
    }
    case 'boolean': {
      const bools = ['true', 'false', '1', '0', 'yes', 'no', 'on', 'off'];
      if (!bools.includes(value.toLowerCase())) {
        errors.push(`${name} must be a boolean value (true/false/1/0/yes/no/on/off), got "${value}"`);
      }
      break;
    }
    case 'json': {
      try {
        JSON.parse(value);
      } catch {
        errors.push(`${name} must be valid JSON (got "${value.slice(0, 40)}${value.length > 40 ? '…' : ''}")`);
      }
      break;
    }
    case 'string':
    default: {
      if (opts.min !== null && value.length < opts.min) {
        errors.push(`${name} must be at least ${opts.min} characters long (got ${value.length})`);
      }
      if (opts.max !== null && value.length > opts.max) {
        errors.push(`${name} must be at most ${opts.max} characters long (got ${value.length})`);
      }
      break;
    }
  }

  return errors;
}

// ─── Parse .env / .env.example file ──────────────────────────────────────────

function parseEnvFile(filePath) {
  const resolved = path.resolve(process.cwd(), filePath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`File not found: ${resolved}`);
  }
  const lines = fs.readFileSync(resolved, 'utf8').split('\n');
  const vars = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    const name = eqIdx >= 0 ? line.slice(0, eqIdx).trim() : line.trim();
    if (/^[A-Z_][A-Z0-9_]*$/i.test(name)) vars.push(name);
  }
  return vars;
}

// ─── Core check ───────────────────────────────────────────────────────────────

function checkVar(name, opts) {
  const result = { name, status: 'pass', errors: [] };
  const value = process.env[name];

  if (value === undefined || value === '') {
    result.status = 'fail';
    if (value === undefined) {
      result.errors.push(`${name} is required but not set`);
    } else {
      result.errors.push(`${name} is set but empty`);
    }
    return result;
  }

  // Allowed values / enum
  if (opts.values && opts.values.length > 0) {
    if (!opts.values.includes(value)) {
      result.status = 'fail';
      result.errors.push(`${name} must be one of [${opts.values.join(', ')}] (got "${value}")`);
      return result;
    }
  }

  // Type validation
  if (opts.type && opts.type !== 'string' || opts.min !== null || opts.max !== null) {
    const typeErrors = validateType(name, value, opts.type, opts);
    if (typeErrors.length > 0) {
      result.status = 'fail';
      result.errors.push(...typeErrors);
    }
  }

  return result;
}

// ─── Output ───────────────────────────────────────────────────────────────────

const RESET  = '\x1b[0m';
const RED    = '\x1b[31m';
const GREEN  = '\x1b[32m';
const YELLOW = '\x1b[33m';
const BOLD   = '\x1b[1m';
const DIM    = '\x1b[2m';

function textOutput(results, elapsed) {
  const passed = results.filter(r => r.status === 'pass');
  const failed = results.filter(r => r.status === 'fail');

  console.log('');
  console.log(`${BOLD}envcheck${RESET} — environment variable validation`);
  console.log(`${DIM}${'─'.repeat(50)}${RESET}`);

  for (const r of results) {
    if (r.status === 'pass') {
      console.log(`  ${GREEN}✔${RESET}  ${r.name}`);
    } else {
      console.log(`  ${RED}✖${RESET}  ${BOLD}${r.name}${RESET}`);
      for (const e of r.errors) {
        console.log(`     ${RED}→ ${e}${RESET}`);
      }
    }
  }

  console.log(`${DIM}${'─'.repeat(50)}${RESET}`);

  if (failed.length === 0) {
    console.log(`${GREEN}${BOLD}✔ All ${passed.length} check(s) passed${RESET} ${DIM}(${elapsed}ms)${RESET}`);
  } else {
    console.log(`${RED}${BOLD}✖ ${failed.length} check(s) failed${RESET}, ${passed.length} passed ${DIM}(${elapsed}ms)${RESET}`);
    console.log('');
  }
  console.log('');
}

function jsonOutput(results, elapsed) {
  const passed = results.filter(r => r.status === 'pass').length;
  const failed = results.filter(r => r.status === 'fail').length;
  const out = {
    passed,
    failed,
    total: results.length,
    elapsed_ms: elapsed,
    ok: failed === 0,
    results: results.map(r => ({
      name: r.name,
      status: r.status,
      errors: r.errors,
    })),
  };
  console.log(JSON.stringify(out, null, 2));
}

// ─── Main ─────────────────────────────────────────────────────────────────────

function main() {
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8'));
  const opts = parseArgs(process.argv);

  if (opts.version) {
    console.log(pkg.version);
    process.exit(0);
  }

  if (opts.help) {
    printHelp();
    process.exit(0);
  }

  const start = Date.now();
  let varNames = [...opts.require];

  // Load from file
  if (opts.file) {
    try {
      const fileVars = parseEnvFile(opts.file);
      varNames = [...new Set([...varNames, ...fileVars])];
    } catch (err) {
      if (opts.output === 'json') {
        console.log(JSON.stringify({ ok: false, error: err.message }));
      } else {
        console.error(`${RED}Error: ${err.message}${RESET}`);
      }
      process.exit(1);
    }
  }

  // Load from prefix
  if (opts.prefix) {
    const prefixVars = Object.keys(process.env).filter(k => k.startsWith(opts.prefix));
    varNames = [...new Set([...varNames, ...prefixVars])];
  }

  if (varNames.length === 0) {
    if (opts.output === 'json') {
      console.log(JSON.stringify({ ok: false, error: 'No variables to check. Use --require, --file, or --prefix.' }));
    } else {
      console.error(`${YELLOW}Warning: No variables to check. Use --require, --file, or --prefix.${RESET}`);
      printHelp();
    }
    process.exit(1);
  }

  const results = varNames.map(name => checkVar(name, opts));
  const elapsed = Date.now() - start;

  if (opts.output === 'json') {
    jsonOutput(results, elapsed);
  } else {
    textOutput(results, elapsed);
  }

  const anyFailed = results.some(r => r.status === 'fail');
  process.exit(anyFailed ? 1 : 0);
}

main();
