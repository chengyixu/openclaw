#!/usr/bin/env node

'use strict';

const fs = require('fs');
const path = require('path');

// ANSI color codes (no external deps)
const c = {
  reset:  '\x1b[0m',
  bold:   '\x1b[1m',
  red:    '\x1b[31m',
  green:  '\x1b[32m',
  yellow: '\x1b[33m',
  cyan:   '\x1b[36m',
  gray:   '\x1b[90m',
  bgRed:  '\x1b[41m',
  bgGreen:'\x1b[42m',
};

function colorize(str, ...codes) {
  // Respect NO_COLOR env var
  if (process.env.NO_COLOR || !process.stdout.isTTY) return str;
  return codes.join('') + str + c.reset;
}

function parseEnvFile(filePath) {
  const abs = path.resolve(filePath);
  if (!fs.existsSync(abs)) {
    console.error(colorize(`Error: File not found: ${abs}`, c.red, c.bold));
    process.exit(1);
  }

  const content = fs.readFileSync(abs, 'utf8');
  const vars = {};

  for (const rawLine of content.split('\n')) {
    const line = rawLine.trim();

    // Skip empty lines and comments
    if (!line || line.startsWith('#')) continue;

    // Handle KEY=VALUE, KEY="VALUE", KEY='VALUE'
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;

    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();

    // Strip surrounding quotes
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (key) vars[key] = value;
  }

  return vars;
}

function printHeader(text) {
  const line = '─'.repeat(Math.min(process.stdout.columns || 80, 80));
  console.log('\n' + colorize(line, c.gray));
  console.log(colorize(` ${text}`, c.bold, c.cyan));
  console.log(colorize(line, c.gray));
}

function printRow(key, value, prefix, keyColor, valueColor) {
  const truncated = value.length > 60 ? value.slice(0, 57) + '...' : value;
  const keyStr   = colorize(prefix + ' ' + key, keyColor, c.bold);
  const valStr   = colorize(truncated || colorize('(empty)', c.gray), valueColor);
  console.log(`  ${keyStr}  =  ${valStr}`);
}

function main() {
  const args = process.argv.slice(2);

  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    console.log(`
${colorize('env-diff-cli', c.bold, c.cyan)} — Compare .env files across environments

${colorize('Usage:', c.bold)}
  env-diff <file1> <file2> [options]

${colorize('Arguments:', c.bold)}
  file1    Base environment file (e.g. .env)
  file2    Target environment file (e.g. .env.production)

${colorize('Options:', c.bold)}
  --keys-only    Show only key names, hide values
  --no-color     Disable color output
  -h, --help     Show this help message

${colorize('Examples:', c.bold)}
  env-diff .env .env.production
  env-diff .env.staging .env.production --keys-only
  NO_COLOR=1 env-diff .env .env.production

${colorize('Exit codes:', c.bold)}
  0  Files are identical (same keys and values)
  1  Differences found
  2  Error (file not found, etc.)
`);
    process.exit(0);
  }

  const keysOnly = args.includes('--keys-only');
  const files = args.filter(a => !a.startsWith('--'));

  if (files.length < 2) {
    console.error(colorize('Error: Please provide two .env file paths.', c.red, c.bold));
    console.error(colorize('Usage: env-diff <file1> <file2>', c.gray));
    process.exit(2);
  }

  const [file1, file2] = files;
  const vars1 = parseEnvFile(file1);
  const vars2 = parseEnvFile(file2);

  const keys1 = new Set(Object.keys(vars1));
  const keys2 = new Set(Object.keys(vars2));
  const allKeys = new Set([...keys1, ...keys2]);

  const onlyIn1   = [];   // missing from file2
  const onlyIn2   = [];   // missing from file1
  const different = [];   // present in both but different value
  const same      = [];   // present in both with same value

  for (const key of [...allKeys].sort()) {
    const in1 = keys1.has(key);
    const in2 = keys2.has(key);

    if (in1 && !in2)       onlyIn1.push(key);
    else if (!in1 && in2)  onlyIn2.push(key);
    else if (vars1[key] !== vars2[key]) different.push(key);
    else                   same.push(key);
  }

  const hasDiff = onlyIn1.length + onlyIn2.length + different.length > 0;

  // Summary header
  console.log(`\n${colorize('env-diff', c.bold, c.cyan)}  ${colorize(path.basename(file1), c.green)} ${colorize('vs', c.gray)} ${colorize(path.basename(file2), c.yellow)}`);
  console.log(colorize(`  ${allKeys.size} total keys  |  ${same.length} identical  |  ${colorize(String(different.length), different.length ? c.yellow : c.gray)} mismatched  |  ${colorize(String(onlyIn1.length + onlyIn2.length), (onlyIn1.length + onlyIn2.length) ? c.red : c.gray)} missing`, c.gray));

  if (!hasDiff) {
    console.log('\n' + colorize('  Files are identical. No differences found.', c.green, c.bold) + '\n');
    process.exit(0);
  }

  // --- Only in file1 (missing from file2) ---
  if (onlyIn1.length > 0) {
    printHeader(`Only in ${path.basename(file1)}  (${onlyIn1.length} key${onlyIn1.length > 1 ? 's' : ''} missing from ${path.basename(file2)})`);
    for (const key of onlyIn1) {
      const value = keysOnly ? '' : vars1[key];
      printRow(key, keysOnly ? '' : value, colorize('-', c.red, c.bold), c.red, c.red);
    }
  }

  // --- Only in file2 (missing from file1) ---
  if (onlyIn2.length > 0) {
    printHeader(`Only in ${path.basename(file2)}  (${onlyIn2.length} key${onlyIn2.length > 1 ? 's' : ''} missing from ${path.basename(file1)})`);
    for (const key of onlyIn2) {
      const value = keysOnly ? '' : vars2[key];
      printRow(key, keysOnly ? '' : value, colorize('+', c.green, c.bold), c.green, c.green);
    }
  }

  // --- Present in both but different values ---
  if (different.length > 0) {
    printHeader(`Mismatched values  (${different.length} key${different.length > 1 ? 's' : ''})`);
    for (const key of different) {
      if (keysOnly) {
        console.log(`  ${colorize('~', c.yellow, c.bold)} ${colorize(key, c.yellow, c.bold)}`);
      } else {
        const v1 = vars1[key].length > 55 ? vars1[key].slice(0, 52) + '...' : vars1[key];
        const v2 = vars2[key].length > 55 ? vars2[key].slice(0, 52) + '...' : vars2[key];
        console.log(`  ${colorize('~', c.yellow, c.bold)} ${colorize(key, c.yellow, c.bold)}`);
        console.log(`      ${colorize(path.basename(file1) + ':', c.green)}  ${v1 || colorize('(empty)', c.gray)}`);
        console.log(`      ${colorize(path.basename(file2) + ':', c.yellow)}  ${v2 || colorize('(empty)', c.gray)}`);
      }
    }
  }

  console.log('');
  process.exit(1);
}

main();
