#!/usr/bin/env node

/**
 * apidoc-gen-cli — Generate API documentation from code comments.
 *
 * Usage:
 *   apidoc generate ./src/routes/ -o api-docs.md
 *   apidoc watch ./src/ -o docs/api.html -f html
 */

import { Command } from 'commander';
import * as path from 'path';
import * as fs from 'fs';
import { scanDirectory, buildApiDoc } from './parser';
import { generate, getExtension } from './generator';
import { startWatcher } from './watcher';
import { OutputFormat } from './types';

const pkg = require('../package.json');

const program = new Command();

program
  .name('apidoc')
  .description('Generate API documentation from JSDoc/TSDoc code comments')
  .version(pkg.version);

program
  .command('generate <source>')
  .alias('gen')
  .description('Scan source files and generate API documentation')
  .option('-o, --output <path>', 'Output file path', 'api-docs')
  .option('-f, --format <format>', 'Output format: markdown, html, json', 'markdown')
  .option('-t, --title <title>', 'API documentation title', 'API Documentation')
  .option('-v, --api-version <version>', 'API version', '1.0.0')
  .option('-b, --base-url <url>', 'Base URL for the API', '')
  .action(async (source: string, opts: any) => {
    const format = validateFormat(opts.format);
    const resolvedSource = path.resolve(source);

    if (!fs.existsSync(resolvedSource)) {
      console.error(`Error: Source path does not exist: ${resolvedSource}`);
      process.exit(1);
    }

    console.log(`\n  Scanning ${resolvedSource}...\n`);

    try {
      const endpoints = await scanDirectory(resolvedSource);

      if (endpoints.length === 0) {
        console.log('  No API endpoints found. Make sure your code has @route tags in JSDoc comments.');
        console.log('  Example:');
        console.log('    /**');
        console.log('     * Get all users');
        console.log('     * @route GET /api/users');
        console.log('     * @response 200 {User[]} - List of users');
        console.log('     */');
        process.exit(0);
      }

      const doc = buildApiDoc(endpoints, {
        title: opts.title,
        version: opts.apiVersion,
        description: '',
        baseUrl: opts.baseUrl,
      });

      const output = generate(doc, format);
      const ext = getExtension(format);
      const outPath = opts.output.endsWith(ext)
        ? path.resolve(opts.output)
        : path.resolve(opts.output + ext);

      const outDir = path.dirname(outPath);
      if (!fs.existsSync(outDir)) {
        fs.mkdirSync(outDir, { recursive: true });
      }

      fs.writeFileSync(outPath, output, 'utf-8');

      console.log(`  Found ${endpoints.length} endpoint(s)`);
      console.log(`  Output: ${outPath}`);
      console.log(`  Format: ${format}\n`);
    } catch (err: any) {
      console.error(`Error: ${err.message}`);
      process.exit(1);
    }
  });

program
  .command('watch <source>')
  .description('Watch source files and regenerate docs on changes')
  .option('-o, --output <path>', 'Output file path', 'api-docs')
  .option('-f, --format <format>', 'Output format: markdown, html, json', 'markdown')
  .option('-t, --title <title>', 'API documentation title', 'API Documentation')
  .option('-v, --api-version <version>', 'API version', '1.0.0')
  .option('-b, --base-url <url>', 'Base URL for the API', '')
  .action((source: string, opts: any) => {
    const format = validateFormat(opts.format);
    const resolvedSource = path.resolve(source);

    if (!fs.existsSync(resolvedSource)) {
      console.error(`Error: Source path does not exist: ${resolvedSource}`);
      process.exit(1);
    }

    startWatcher({
      source: resolvedSource,
      output: path.resolve(opts.output + getExtension(format)),
      format,
      title: opts.title,
      version: opts.apiVersion,
      baseUrl: opts.baseUrl,
    });
  });

function validateFormat(format: string): OutputFormat {
  const valid: OutputFormat[] = ['markdown', 'html', 'json'];
  if (!valid.includes(format as OutputFormat)) {
    console.error(`Error: Invalid format "${format}". Must be one of: ${valid.join(', ')}`);
    process.exit(1);
  }
  return format as OutputFormat;
}

program.parse(process.argv);

// Show help if no command specified
if (!process.argv.slice(2).length) {
  program.outputHelp();
}
