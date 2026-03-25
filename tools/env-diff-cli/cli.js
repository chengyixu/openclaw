#!/usr/bin/env node

'use strict';

const fs = require('fs');
const path = require('path');

// ANSI color codes
const C = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m',
  bgRed: '\x1b[41m',
  bgGreen: '\x1b[42m',
};

function color(str, ...codes) {
  if (!process.stdout.isTTY) return str;
  return codes.map(c => C[c] || '').join('') + str + C.reset;
}

function parseEnvFile(filePath) {
  let content;
  try {
    content = fs.readFileSync(filePath, 'utf8');
  } catch (err) {
    console.error(color(`Error reading file: ${filePath}`, 'red', 'bold'));
    console.error(color(`  ${err.message}`, 'red'));
    process.exit(2);
  }

  const vars = {};
  const lines = content.split('\n');

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const trimmed = raw.trim();

    // Skip empty lines and comments
    if (!trimmed || trimmed.startsWith('#')) continue;

    // Handle export KEY=VALUE syntax
    const line = trimmed.startsWith('export ') ? trimmed.slice(7).trim() : trimmed;

    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;

    const key = line.slice(0, eqIdx).trim();
    if (!key || !/^[A-Za-z_][A-Za-z0-9_.]*$/.test(key)) continue;

    let value = line.slice(eqIdx + 1);

    // Handle quoted values: "value" or 'value'
    if ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    } else {
      // Strip inline comments (# comment at end of unquoted value)
      const commentIdx = value.indexOf(' #');
      if (commentIdx !== -1) {
        value = value.slice(0, commentIdx).trim();
      }
      value = value.trim();
    }

    vars[key] = value;
  }

  return vars;
}

function maskSecret(value) {
  if (!value) return color('(empty)', 'gray');
  if (value.length <= 4) return '***';
  return value.slice(0, 2) + '***' + value.slice(-2);
}

function showUsage() {
  console.log(`
${color('env-diff-cli', 'cyan', 'bold')} — Compare .env files across environments

${color('USAGE', 'bold')}
  env-diff <file1> <file2> [options]
  env-diff --check <template> <target>

${color('COMMANDS', 'bold')}
  env-diff .env .env.production          Show all differences
  env-diff .env .env.staging             Compare with staging
  env-diff --check .env.example .env     Exit 1 if .env missing vars from .env.example

${color('OPTIONS', 'bold')}
  --missing-only     Only show vars in file1 but not in file2
  --values           Also compare values (masks secrets with ***)
  --check            CI mode: exit code 1 if target is missing required vars
  --no-color         Disable colored output
  -h, --help         Show this help

${color('CI/CD EXAMPLES', 'bold')}
  # Fail deployment if .env is missing required variables
  if env-diff --check .env.example .env; then
    echo "All required env vars present"
  else
    echo "Missing env vars — aborting deploy"
    exit 1
  fi

  # GitHub Actions step
  - name: Validate environment
    run: env-diff --check .env.example .env

  # Show what's different between environments
  env-diff .env.staging .env.production --values
`);
}

function diffEnvFiles(file1, file2, opts) {
  const vars1 = parseEnvFile(file1);
  const vars2 = parseEnvFile(file2);

  const keys1 = new Set(Object.keys(vars1));
  const keys2 = new Set(Object.keys(vars2));
  const allKeys = new Set([...keys1, ...keys2]);
  const sortedKeys = Array.from(allKeys).sort();

  const missing = [];   // in file1 but not file2
  const extra = [];     // in file2 but not file1
  const changed = [];   // in both but different values
  const same = [];      // in both with same values

  for (const key of sortedKeys) {
    const inFile1 = keys1.has(key);
    const inFile2 = keys2.has(key);

    if (inFile1 && !inFile2) {
      missing.push(key);
    } else if (!inFile1 && inFile2) {
      extra.push(key);
    } else if (inFile1 && inFile2) {
      if (vars1[key] !== vars2[key]) {
        changed.push(key);
      } else {
        same.push(key);
      }
    }
  }

  const label1 = path.basename(file1);
  const label2 = path.basename(file2);

  console.log(`\n${color('env-diff', 'cyan', 'bold')}  ${color(label1, 'bold')} → ${color(label2, 'bold')}\n`);

  if (opts.missingOnly) {
    if (missing.length === 0) {
      console.log(color(`  No missing variables. ${label2} has all vars from ${label1}.`, 'green'));
    } else {
      console.log(color(`  Missing in ${label2} (${missing.length}):`, 'red', 'bold'));
      for (const key of missing) {
        const valDisplay = opts.values ? `  ${color(maskSecret(vars1[key]), 'gray')}` : '';
        console.log(color(`  - ${key}`, 'red') + valDisplay);
      }
    }
    console.log('');
    return { missing, extra, changed, same };
  }

  // Missing vars (in file1, not in file2)
  if (missing.length > 0) {
    console.log(color(`  Missing in ${label2} (${missing.length}):`, 'red', 'bold'));
    for (const key of missing) {
      const valDisplay = opts.values ? `  ${color(maskSecret(vars1[key]), 'gray')}` : '';
      console.log(color(`  - ${key}`, 'red') + valDisplay);
    }
    console.log('');
  }

  // Extra vars (in file2, not in file1)
  if (extra.length > 0) {
    console.log(color(`  Extra in ${label2} (${extra.length}):`, 'yellow', 'bold'));
    for (const key of extra) {
      const valDisplay = opts.values ? `  ${color(maskSecret(vars2[key]), 'gray')}` : '';
      console.log(color(`  + ${key}`, 'yellow') + valDisplay);
    }
    console.log('');
  }

  // Changed vars (different values)
  if (opts.values && changed.length > 0) {
    console.log(color(`  Changed values (${changed.length}):`, 'yellow', 'bold'));
    for (const key of changed) {
      console.log(color(`  ~ ${key}`, 'yellow'));
      console.log(color(`      ${label1}: `, 'gray') + color(maskSecret(vars1[key]), 'red'));
      console.log(color(`      ${label2}: `, 'gray') + color(maskSecret(vars2[key]), 'green'));
    }
    console.log('');
  } else if (!opts.values && changed.length > 0) {
    console.log(color(`  Changed values (${changed.length}):`, 'yellow', 'bold'));
    for (const key of changed) {
      console.log(color(`  ~ ${key}`, 'yellow') + color('  (use --values to compare)', 'gray'));
    }
    console.log('');
  }

  // Matching vars
  if (same.length > 0) {
    console.log(color(`  Matching (${same.length}):`, 'green', 'bold'));
    for (const key of same) {
      const valDisplay = opts.values ? `  ${color(maskSecret(vars1[key]), 'gray')}` : '';
      console.log(color(`  ✓ ${key}`, 'green') + valDisplay);
    }
    console.log('');
  }

  // Summary line
  const parts = [];
  if (missing.length) parts.push(color(`${missing.length} missing`, 'red'));
  if (extra.length) parts.push(color(`${extra.length} extra`, 'yellow'));
  if (changed.length) parts.push(color(`${changed.length} changed`, 'yellow'));
  if (same.length) parts.push(color(`${same.length} matching`, 'green'));

  if (parts.length === 0) {
    console.log(color('  Files are identical.', 'green', 'bold'));
  } else {
    console.log(color('  Summary: ', 'bold') + parts.join(', '));
  }
  console.log('');

  return { missing, extra, changed, same };
}

function checkMode(template, target) {
  const templateVars = parseEnvFile(template);
  const targetVars = parseEnvFile(target);

  const required = Object.keys(templateVars);
  const missing = required.filter(k => !(k in targetVars));

  const tLabel = path.basename(template);
  const dLabel = path.basename(target);

  if (missing.length === 0) {
    console.log(color(`✓ ${dLabel} has all ${required.length} required variables from ${tLabel}`, 'green', 'bold'));
    return 0;
  } else {
    console.log(color(`✗ ${dLabel} is missing ${missing.length} required variable(s) from ${tLabel}:`, 'red', 'bold'));
    for (const key of missing) {
      console.log(color(`  - ${key}`, 'red'));
    }
    return 1;
  }
}

// Main
const args = process.argv.slice(2);

if (args.length === 0 || args.includes('-h') || args.includes('--help')) {
  showUsage();
  process.exit(0);
}

const opts = {
  missingOnly: args.includes('--missing-only'),
  values: args.includes('--values'),
  check: args.includes('--check'),
  noColor: args.includes('--no-color'),
};

if (opts.noColor) {
  Object.keys(C).forEach(k => { C[k] = ''; });
}

const files = args.filter(a => !a.startsWith('-'));

if (opts.check) {
  if (files.length < 2) {
    console.error(color('Error: --check requires two files: env-diff --check <template> <target>', 'red'));
    process.exit(2);
  }
  const code = checkMode(files[0], files[1]);
  process.exit(code);
} else {
  if (files.length < 2) {
    console.error(color('Error: Please provide two .env files to compare.', 'red'));
    console.error(color('Usage: env-diff <file1> <file2> [options]', 'gray'));
    process.exit(2);
  }
  const { missing, extra, changed } = diffEnvFiles(files[0], files[1], opts);
  // Non-zero exit if differences found (useful for CI)
  if (missing.length || extra.length || changed.length) {
    process.exit(1);
  }
}
