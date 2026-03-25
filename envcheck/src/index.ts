#!/usr/bin/env node

import { Command } from 'commander';
import { parseEnvFile } from './parser';
import { checkEnv } from './checker';
import { formatResult, OutputFormat } from './formatter';
import chalk from 'chalk';

const pkg = require('../package.json');

const program = new Command();

program
  .name('envcheck')
  .description('Validate .env files against .env.example — find missing, extra, and empty variables')
  .version(pkg.version)
  .option('-e, --env <path>', 'path to .env file', '.env')
  .option('-t, --template <path>', 'path to template file (e.g. .env.example)', '.env.example')
  .option('-s, --strict', 'exit with code 1 if any variables are missing (for CI/CD)', false)
  .option('-f, --format <format>', 'output format: text or json', 'text')
  .option('--strict-empty', 'also fail on empty variables in strict mode', false)
  .option('--strict-extra', 'also fail on extra variables in strict mode', false)
  .action((options) => {
    const envPath: string = options.env;
    const templatePath: string = options.template;
    const strict: boolean = options.strict;
    const strictEmpty: boolean = options.strictEmpty;
    const strictExtra: boolean = options.strictExtra;
    const format: OutputFormat = options.format as OutputFormat;

    if (format !== 'text' && format !== 'json') {
      console.error(chalk.red(`Invalid format "${format}". Use "text" or "json".`));
      process.exit(2);
    }

    // Parse both files
    const env = parseEnvFile(envPath);
    const template = parseEnvFile(templatePath);

    // Check if files exist
    if (!template.exists) {
      if (format === 'json') {
        console.log(JSON.stringify({ error: `Template file not found: ${templatePath}` }, null, 2));
      } else {
        console.error(chalk.red(`\n  Template file not found: ${templatePath}`));
        console.error(chalk.gray('  Create a .env.example or specify a template with --template\n'));
      }
      process.exit(2);
    }

    if (!env.exists) {
      if (format === 'json') {
        console.log(JSON.stringify({ error: `Env file not found: ${envPath}` }, null, 2));
      } else {
        console.error(chalk.red(`\n  Env file not found: ${envPath}`));
        console.error(chalk.gray('  Create a .env file or specify one with --env\n'));
      }
      process.exit(2);
    }

    // Run the check
    const result = checkEnv(env, template);

    // Output
    console.log(formatResult(result, format));

    // Exit code logic for strict mode
    if (strict) {
      let shouldFail = false;

      if (result.missing.length > 0) {
        shouldFail = true;
      }
      if (strictEmpty && result.empty.length > 0) {
        shouldFail = true;
      }
      if (strictExtra && result.extra.length > 0) {
        shouldFail = true;
      }

      if (shouldFail) {
        process.exit(1);
      }
    }
  });

program.parse();
