#!/usr/bin/env node
'use strict';

const { program } = require('commander');
const fs = require('fs');
const path = require('path');

let chalk;
try {
  chalk = require('chalk');
} catch (e) {
  chalk = { red: s => s, green: s => s, yellow: s => s, cyan: s => s, bold: s => s, gray: s => s, blue: s => s };
}

const pkg = require('../package.json');

function parseEnvFile(filePath) {
  const abs = path.resolve(filePath);
  if (!fs.existsSync(abs)) {
    console.error(chalk.red(`File not found: ${filePath}`));
    process.exit(1);
  }
  const content = fs.readFileSync(abs, 'utf8');
  const result = {};
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const value = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
    result[key] = value;
  }
  return result;
}

function diffEnvFiles(files, options) {
  const parsed = files.map(f => ({ file: f, env: parseEnvFile(f) }));
  const allKeys = new Set();
  for (const p of parsed) Object.keys(p.env).forEach(k => allKeys.add(k));

  const keys = Array.from(allKeys).sort();
  let missingCount = 0;
  let mismatchCount = 0;
  let matchCount = 0;

  console.log(chalk.bold('\nenvdiff — .env file comparison\n'));
  console.log(chalk.cyan('Files:'));
  parsed.forEach((p, i) => console.log(`  [${i + 1}] ${p.file}`));
  console.log('');

  const rows = [];
  for (const key of keys) {
    const values = parsed.map(p => p.env[key]);
    const hasAll = values.every(v => v !== undefined);
    const allSame = hasAll && values.every(v => v === values[0]);

    if (!hasAll) {
      missingCount++;
      if (!options.missing && !options.all) continue;
      rows.push({ key, values, status: 'missing' });
    } else if (!allSame) {
      mismatchCount++;
      if (!options.mismatch && !options.all) continue;
      rows.push({ key, values, status: 'mismatch' });
    } else {
      matchCount++;
      if (!options.all) continue;
      rows.push({ key, values, status: 'match' });
    }
  }

  if (rows.length === 0) {
    console.log(chalk.green('No differences found! All .env files are in sync.\n'));
  }

  for (const row of rows) {
    if (row.status === 'missing') {
      console.log(chalk.red(`MISSING  ${row.key}`));
      row.values.forEach((v, i) => {
        const label = `  [${i + 1}] ${parsed[i].file}:`;
        if (v === undefined) {
          console.log(chalk.red(`${label} <NOT PRESENT>`));
        } else {
          const display = options.values ? v : (v ? '<set>' : '<empty>');
          console.log(chalk.green(`${label} ${display}`));
        }
      });
    } else if (row.status === 'mismatch') {
      console.log(chalk.yellow(`MISMATCH ${row.key}`));
      row.values.forEach((v, i) => {
        const label = `  [${i + 1}] ${parsed[i].file}:`;
        const display = options.values ? v : (v ? '<set>' : '<empty>');
        console.log(`${label} ${display}`);
      });
    } else {
      console.log(chalk.green(`MATCH    ${row.key}`));
    }
    console.log('');
  }

  console.log(chalk.bold('Summary:'));
  console.log(`  ${chalk.green(matchCount)} matching keys`);
  console.log(`  ${chalk.yellow(mismatchCount)} mismatched values`);
  console.log(`  ${chalk.red(missingCount)} missing keys`);
  console.log(`  ${keys.length} total keys\n`);

  if (missingCount > 0 || mismatchCount > 0) process.exit(1);
}

program
  .name('envdiff')
  .description('Compare .env files across environments')
  .version(pkg.version)
  .argument('<files...>', 'Two or more .env files to compare')
  .option('-m, --missing', 'Show only missing keys (default behavior)')
  .option('-x, --mismatch', 'Show only value mismatches')
  .option('-a, --all', 'Show all keys including matches')
  .option('-v, --values', 'Show actual values (default: masked)')
  .action((files, options) => {
    if (files.length < 2) {
      console.error(chalk.red('Error: At least 2 files required'));
      process.exit(1);
    }
    // Default: show both missing and mismatch
    if (!options.missing && !options.mismatch && !options.all) {
      options.missing = true;
      options.mismatch = true;
    }
    diffEnvFiles(files, options);
  });

program.parse();
