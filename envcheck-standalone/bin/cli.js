#!/usr/bin/env node

'use strict';

const fs = require('fs');
const path = require('path');
const { program } = require('commander');
const chalk = require('chalk');

const VERSION = '1.0.0';

program
  .name('envcheck')
  .version(VERSION)
  .description('Validate .env files against .env.example template')
  .option('-e, --env <file>', '.env file to validate', '.env')
  .option('-t, --template <file>', 'template file to validate against', '.env.example')
  .option('--strict', 'Fail if any keys are extra or empty')
  .option('--json', 'Output results as JSON')
  .option('--no-color', 'Disable colored output')
  .option('-q, --quiet', 'Only show errors, not passing checks')
  .parse(process.argv);

const opts = program.opts();

function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return null;
  const content = fs.readFileSync(filePath, 'utf8');
  const vars = {};
  const lines = content.split('\n');

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;

    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim()
      .replace(/^["']/, '').replace(/["']$/, '');

    vars[key] = val;
  }

  return vars;
}

function guessType(val) {
  if (val === '') return 'empty';
  if (val === 'true' || val === 'false') return 'boolean';
  if (!isNaN(Number(val)) && val !== '') return 'number';
  if (/^https?:\/\//.test(val)) return 'url';
  if (/^\d{4}-\d{2}-\d{2}/.test(val)) return 'date';
  if (val.length >= 32 && /^[a-zA-Z0-9_\-+/=]+$/.test(val)) return 'secret';
  return 'string';
}

function main() {
  const envFile = path.resolve(process.cwd(), opts.env);
  const templateFile = path.resolve(process.cwd(), opts.template);

  if (!opts.json) {
    console.log(chalk.bold.blue('\n  envcheck-cli v' + VERSION + '\n'));
  }

  // Check template exists
  if (!fs.existsSync(templateFile)) {
    if (opts.json) {
      console.log(JSON.stringify({ error: `Template file not found: ${opts.template}` }));
    } else {
      console.error(chalk.red(`  Error: Template file not found: ${opts.template}`));
      console.error(chalk.gray(`  Create a ${opts.template} file with your expected keys.\n`));
    }
    process.exit(1);
  }

  // Check .env exists
  if (!fs.existsSync(envFile)) {
    if (opts.json) {
      console.log(JSON.stringify({ error: `Env file not found: ${opts.env}` }));
    } else {
      console.error(chalk.red(`  Error: Env file not found: ${opts.env}`));
      console.error(chalk.gray(`  Copy ${opts.template} to ${opts.env} and fill in your values.\n`));
    }
    process.exit(1);
  }

  const template = parseEnvFile(templateFile);
  const env = parseEnvFile(envFile);

  if (!opts.json) {
    console.log(chalk.gray(`  Template: ${opts.template} (${Object.keys(template).length} keys)`));
    console.log(chalk.gray(`  Env file: ${opts.env} (${Object.keys(env).length} keys)\n`));
  }

  const missing = [];
  const empty = [];
  const typeMismatch = [];
  const extra = [];
  const passing = [];

  // Check for missing and type mismatches
  for (const key of Object.keys(template)) {
    if (!(key in env)) {
      missing.push(key);
    } else if (env[key] === '' || env[key] === undefined) {
      empty.push(key);
    } else {
      const templateType = guessType(template[key]);
      const envType = guessType(env[key]);

      if (template[key] !== '' && templateType !== 'secret' && templateType !== envType) {
        typeMismatch.push({ key, expected: templateType, got: envType, value: env[key] });
      } else {
        passing.push(key);
      }
    }
  }

  // Check for extra keys
  for (const key of Object.keys(env)) {
    if (!(key in template)) {
      extra.push(key);
    }
  }

  if (opts.json) {
    console.log(JSON.stringify({
      template: opts.template,
      envFile: opts.env,
      totalTemplate: Object.keys(template).length,
      totalEnv: Object.keys(env).length,
      missing,
      empty,
      typeMismatch,
      extra,
      passing,
      valid: missing.length === 0 && empty.length === 0
    }, null, 2));
    process.exit(missing.length > 0 || empty.length > 0 ? 1 : 0);
  }

  // Human-readable output
  if (missing.length === 0 && empty.length === 0 && typeMismatch.length === 0) {
    console.log(chalk.green('  ✓ All required environment variables are set!\n'));
  }

  if (!opts.quiet && passing.length > 0) {
    console.log(chalk.bold('  Passing checks:'));
    for (const key of passing) {
      const type = guessType(env[key]);
      console.log(chalk.green('    ✓ ') + key + chalk.gray(' [' + type + ']'));
    }
    console.log();
  }

  if (missing.length > 0) {
    console.log(chalk.bold.red('  Missing keys (required by template):'));
    for (const key of missing) {
      const hint = template[key] ? chalk.gray(' (example: ' + template[key].slice(0, 30) + ')') : '';
      console.log(chalk.red('    ✗ ') + key + hint);
    }
    console.log();
  }

  if (empty.length > 0) {
    console.log(chalk.bold.yellow('  Empty values (keys exist but have no value):'));
    for (const key of empty) {
      console.log(chalk.yellow('    ⚠ ') + key);
    }
    console.log();
  }

  if (typeMismatch.length > 0) {
    console.log(chalk.bold.yellow('  Type mismatches:'));
    for (const { key, expected, got, value } of typeMismatch) {
      console.log(chalk.yellow('    ~ ') + key +
        chalk.gray(' expected ' + expected + ', got ' + got + ' (') +
        chalk.white(value.slice(0, 20)) +
        chalk.gray(')'));
    }
    console.log();
  }

  if (extra.length > 0) {
    console.log(chalk.bold.cyan('  Extra keys (in .env but not in template):'));
    for (const key of extra) {
      console.log(chalk.cyan('    + ') + key + chalk.gray(' = ' + (env[key] || '(empty)')));
    }
    console.log();
  }

  // Summary
  const issues = missing.length + empty.length;
  if (issues > 0) {
    console.log(chalk.bold.red('  ' + issues + ' issue(s) found. Fix them before deploying.\n'));
    if (opts.strict || missing.length > 0) {
      process.exit(1);
    }
  } else {
    console.log(chalk.bold.green('  ✓ Environment check passed!\n'));
  }
}

main();
