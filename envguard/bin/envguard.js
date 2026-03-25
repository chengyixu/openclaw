#!/usr/bin/env node

import { program } from 'commander';
import chalk from 'chalk';
import { writeFile } from 'node:fs/promises';
import { validateEnvVar, parseEnvFile, parseSchema, inferSchemaFromExample } from '../lib/validator.js';

program
  .name('envguard')
  .description('Validate environment variables before deployment')
  .version('1.0.0');

program
  .command('check')
  .description('Validate current environment variables')
  .option('-s, --schema <file>', 'Schema file (.envguard.json)')
  .option('-e, --example <file>', 'Infer schema from .env.example')
  .option('--env-file <file>', 'Load env vars from file instead of process.env')
  .option('--json', 'Output as JSON')
  .option('--strict', 'Fail on warnings too')
  .action(async (options) => {
    let schema;

    if (options.schema) {
      schema = await parseSchema(options.schema);
      if (!schema) {
        console.error(chalk.red(`  Cannot read schema: ${options.schema}`));
        process.exit(2);
      }
    } else if (options.example) {
      const exampleVars = await parseEnvFile(options.example);
      if (!exampleVars) {
        console.error(chalk.red(`  Cannot read example: ${options.example}`));
        process.exit(2);
      }
      schema = inferSchemaFromExample(exampleVars);
    } else {
      // Auto-discover
      schema = await parseSchema('.envguard.json')
        || await parseSchema('.env.schema.json');

      if (!schema) {
        const example = await parseEnvFile('.env.example') || await parseEnvFile('.env.sample');
        if (example) {
          schema = inferSchemaFromExample(example);
        }
      }

      if (!schema) {
        console.error(chalk.yellow('  No schema found. Create .envguard.json or provide --schema/--example'));
        console.error(chalk.gray('  Run `envguard init` to generate a schema from your .env.example'));
        process.exit(2);
      }
    }

    // Get env vars
    let env;
    if (options.envFile) {
      env = await parseEnvFile(options.envFile);
      if (!env) {
        console.error(chalk.red(`  Cannot read env file: ${options.envFile}`));
        process.exit(2);
      }
    } else {
      env = process.env;
    }

    // Validate
    const allErrors = [];
    const passed = [];

    for (const [name, rules] of Object.entries(schema)) {
      const errors = validateEnvVar(name, env[name], rules);
      if (errors.length > 0) {
        allErrors.push(...errors);
      } else {
        passed.push(name);
      }
    }

    if (options.json) {
      console.log(JSON.stringify({
        valid: allErrors.length === 0,
        passed: passed.length,
        failed: allErrors.length,
        errors: allErrors,
      }, null, 2));
    } else {
      if (passed.length > 0) {
        console.log(chalk.green(`  ✓ ${passed.length} variables valid`));
      }

      if (allErrors.length > 0) {
        console.log(chalk.red(`  ✗ ${allErrors.length} errors:\n`));
        for (const err of allErrors) {
          console.log(chalk.red(`    ${err.name}: ${err.message}`));
        }
      } else {
        console.log(chalk.green('\n  All environment variables are valid!'));
      }
    }

    if (allErrors.length > 0) {
      process.exit(1);
    }
  });

program
  .command('init')
  .description('Generate a schema from .env.example')
  .option('-e, --example <file>', 'Source file', '.env.example')
  .option('-o, --output <file>', 'Output schema file', '.envguard.json')
  .action(async (options) => {
    const exampleVars = await parseEnvFile(options.example);
    if (!exampleVars) {
      console.error(chalk.red(`  Cannot read: ${options.example}`));
      process.exit(2);
    }

    const schema = inferSchemaFromExample(exampleVars);
    await writeFile(options.output, JSON.stringify(schema, null, 2) + '\n');
    console.log(chalk.green(`  ✓ Schema generated: ${options.output}`));
    console.log(chalk.gray(`  ${Object.keys(schema).length} variables defined`));
  });

program
  .command('diff')
  .description('Compare .env against .env.example for missing vars')
  .option('--env <file>', 'Env file to check', '.env')
  .option('--example <file>', 'Example to compare against', '.env.example')
  .action(async (options) => {
    const env = await parseEnvFile(options.env);
    const example = await parseEnvFile(options.example);

    if (!env) { console.error(chalk.red(`  Cannot read: ${options.env}`)); process.exit(2); }
    if (!example) { console.error(chalk.red(`  Cannot read: ${options.example}`)); process.exit(2); }

    const missing = Object.keys(example).filter(k => !(k in env));
    const extra = Object.keys(env).filter(k => !(k in example));

    if (missing.length > 0) {
      console.log(chalk.red(`\n  Missing from ${options.env}:`));
      missing.forEach(k => console.log(chalk.red(`    - ${k}`)));
    }

    if (extra.length > 0) {
      console.log(chalk.yellow(`\n  Extra in ${options.env} (not in example):`));
      extra.forEach(k => console.log(chalk.yellow(`    + ${k}`)));
    }

    if (missing.length === 0 && extra.length === 0) {
      console.log(chalk.green('  ✓ .env matches .env.example'));
    }

    if (missing.length > 0) process.exit(1);
  });

program.parse();
