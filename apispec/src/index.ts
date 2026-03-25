#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import * as path from 'path';
import * as fs from 'fs';
import { scanDirectory } from './scanner';
import { generateSpec, specToString, writeSpec, generateRouteStubs, GeneratorOptions } from './generator';
import { validateSpec } from './validator';
import { diffSpecs } from './differ';

const program = new Command();

program
  .name('apispec')
  .version('1.0.0')
  .description('Generate OpenAPI specs from Express/Fastify/Koa route files');

// ─── SCAN ──────────────────────────────────────────────────────────────────────

program
  .command('scan <dir>')
  .description('Scan route files and generate an OpenAPI spec')
  .option('-o, --output <path>', 'Output file path (default: stdout)')
  .option('-f, --format <format>', 'Output format: yaml or json', 'yaml')
  .option('-t, --title <title>', 'API title', 'API Documentation')
  .option('-v, --api-version <version>', 'API version', '1.0.0')
  .option('-d, --description <desc>', 'API description')
  .option('-s, --server <url>', 'Server URL', 'http://localhost:3000')
  .option('--verbose', 'Show detailed output', false)
  .action(async (dir: string, opts: any) => {
    try {
      const resolvedDir = path.resolve(dir);
      console.log(chalk.cyan(`Scanning routes in: ${resolvedDir}`));

      const { routes, framework } = await scanDirectory(resolvedDir);

      if (routes.length === 0) {
        console.log(chalk.yellow('No routes found. Make sure the directory contains Express, Fastify, or Koa route files.'));
        process.exit(0);
      }

      console.log(chalk.green(`Found ${routes.length} route(s) [${framework}]`));

      if (opts.verbose) {
        console.log('');
        for (const route of routes) {
          const methodColor = getMethodColor(route.method);
          console.log(
            `  ${methodColor(route.method.padEnd(7))} ${route.path}` +
            (route.middleware.length > 0 ? chalk.gray(` [${route.middleware.join(', ')}]`) : '') +
            chalk.gray(` -> ${route.handler}`) +
            chalk.dim(` (${path.relative(resolvedDir, route.file)}:${route.line})`)
          );
        }
        console.log('');
      }

      const specOptions: GeneratorOptions = {
        title: opts.title,
        version: opts.apiVersion,
        description: opts.description || `Auto-generated API spec from ${path.basename(resolvedDir)}`,
        serverUrl: opts.server,
        format: opts.format,
      };

      const spec = generateSpec(routes, specOptions);

      if (opts.output) {
        const outputPath = path.resolve(opts.output);
        writeSpec(spec, outputPath, opts.format);
        console.log(chalk.green(`Spec written to: ${outputPath}`));
      } else {
        console.log('');
        console.log(specToString(spec, opts.format));
      }
    } catch (err: any) {
      console.error(chalk.red(`Error: ${err.message}`));
      process.exit(1);
    }
  });

// ─── VALIDATE ──────────────────────────────────────────────────────────────────

program
  .command('validate <spec>')
  .description('Validate an OpenAPI spec file')
  .option('--strict', 'Treat warnings as errors', false)
  .action((specPath: string, opts: any) => {
    try {
      const resolvedPath = path.resolve(specPath);
      if (!fs.existsSync(resolvedPath)) {
        console.error(chalk.red(`File not found: ${resolvedPath}`));
        process.exit(1);
      }

      console.log(chalk.cyan(`Validating: ${resolvedPath}`));
      console.log('');

      const result = validateSpec(resolvedPath);

      // Errors
      if (result.errors.length > 0) {
        console.log(chalk.red.bold(`  ERRORS (${result.errors.length}):`));
        for (const err of result.errors) {
          console.log(chalk.red(`    ${err.path}: ${err.message}`));
        }
        console.log('');
      }

      // Warnings
      if (result.warnings.length > 0) {
        console.log(chalk.yellow.bold(`  WARNINGS (${result.warnings.length}):`));
        for (const warn of result.warnings) {
          console.log(chalk.yellow(`    ${warn.path}: ${warn.message}`));
        }
        console.log('');
      }

      // Info
      if (result.info.length > 0) {
        console.log(chalk.blue.bold(`  SUGGESTIONS (${result.info.length}):`));
        for (const info of result.info) {
          console.log(chalk.blue(`    ${info.path}: ${info.message}`));
        }
        console.log('');
      }

      // Summary
      const icon = result.valid ? chalk.green('VALID') : chalk.red('INVALID');
      console.log(`  ${icon} ${result.summary}`);

      const exitCode = result.valid ? 0 : 1;
      const strictFail = opts.strict && result.warnings.length > 0;
      process.exit(strictFail ? 1 : exitCode);
    } catch (err: any) {
      console.error(chalk.red(`Error: ${err.message}`));
      process.exit(1);
    }
  });

// ─── DIFF ──────────────────────────────────────────────────────────────────────

program
  .command('diff <old> <new>')
  .description('Diff two OpenAPI spec files')
  .option('--breaking-only', 'Show only breaking changes', false)
  .action((oldPath: string, newPath: string, opts: any) => {
    try {
      const resolvedOld = path.resolve(oldPath);
      const resolvedNew = path.resolve(newPath);

      if (!fs.existsSync(resolvedOld)) {
        console.error(chalk.red(`File not found: ${resolvedOld}`));
        process.exit(1);
      }
      if (!fs.existsSync(resolvedNew)) {
        console.error(chalk.red(`File not found: ${resolvedNew}`));
        process.exit(1);
      }

      console.log(chalk.cyan(`Comparing:`));
      console.log(chalk.dim(`  Old: ${resolvedOld}`));
      console.log(chalk.dim(`  New: ${resolvedNew}`));
      console.log('');

      const result = diffSpecs(resolvedOld, resolvedNew);

      if (result.entries.length === 0) {
        console.log(chalk.green('  No differences found.'));
        process.exit(0);
      }

      const entries = opts.breakingOnly ? result.breakingChanges : result.entries;

      // Group by type
      const added = entries.filter(e => e.type === 'added');
      const removed = entries.filter(e => e.type === 'removed');
      const changed = entries.filter(e => e.type === 'changed');

      if (added.length > 0) {
        console.log(chalk.green.bold('  ADDED:'));
        for (const entry of added) {
          const brk = entry.breaking ? chalk.red(' [BREAKING]') : '';
          console.log(chalk.green(`    + ${entry.description}${brk}`));
        }
        console.log('');
      }

      if (removed.length > 0) {
        console.log(chalk.red.bold('  REMOVED:'));
        for (const entry of removed) {
          const brk = entry.breaking ? chalk.red(' [BREAKING]') : '';
          console.log(chalk.red(`    - ${entry.description}${brk}`));
        }
        console.log('');
      }

      if (changed.length > 0) {
        console.log(chalk.yellow.bold('  CHANGED:'));
        for (const entry of changed) {
          const brk = entry.breaking ? chalk.red(' [BREAKING]') : '';
          console.log(chalk.yellow(`    ~ ${entry.description}${brk}`));
        }
        console.log('');
      }

      console.log(`  ${result.summary}`);

      if (result.breakingChanges.length > 0) {
        console.log(chalk.red.bold(`\n  ${result.breakingChanges.length} BREAKING CHANGE(S) DETECTED`));
        process.exit(1);
      }
    } catch (err: any) {
      console.error(chalk.red(`Error: ${err.message}`));
      process.exit(1);
    }
  });

// ─── SERVE ─────────────────────────────────────────────────────────────────────

program
  .command('serve <spec>')
  .description('Serve Swagger UI for an OpenAPI spec')
  .option('-p, --port <port>', 'Port number', '8080')
  .action(async (specPath: string, opts: any) => {
    try {
      const resolvedPath = path.resolve(specPath);
      if (!fs.existsSync(resolvedPath)) {
        console.error(chalk.red(`File not found: ${resolvedPath}`));
        process.exit(1);
      }

      const port = parseInt(opts.port, 10);
      const express = require('express');
      const swaggerUi = require('swagger-ui-express');
      const yaml = require('js-yaml');

      const content = fs.readFileSync(resolvedPath, 'utf-8');
      const spec = resolvedPath.endsWith('.json')
        ? JSON.parse(content)
        : yaml.load(content);

      const app = express();

      app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(spec, {
        customCss: '.swagger-ui .topbar { display: none }',
        customSiteTitle: spec.info?.title || 'API Documentation',
      }));

      // Serve raw spec
      app.get('/spec.json', (_req: any, res: any) => res.json(spec));
      app.get('/spec.yaml', (_req: any, res: any) => {
        res.type('text/yaml').send(yaml.dump(spec));
      });

      // Redirect root to docs
      app.get('/', (_req: any, res: any) => res.redirect('/api-docs'));

      const server = app.listen(port, () => {
        const url = `http://localhost:${port}/api-docs`;
        console.log(chalk.green(`Swagger UI running at: ${url}`));
        console.log(chalk.dim(`  Raw spec: http://localhost:${port}/spec.json`));
        console.log(chalk.dim(`  Press Ctrl+C to stop`));

        // Try to open browser
        try {
          const open = require('open');
          open(url).catch(() => {});
        } catch {
          // open is optional
        }
      });

      // Graceful shutdown
      process.on('SIGINT', () => {
        console.log(chalk.dim('\nShutting down...'));
        server.close();
        process.exit(0);
      });
    } catch (err: any) {
      console.error(chalk.red(`Error: ${err.message}`));
      process.exit(1);
    }
  });

// ─── GENERATE ──────────────────────────────────────────────────────────────────

program
  .command('generate <spec>')
  .description('Generate route stubs from an OpenAPI spec')
  .option('-f, --framework <framework>', 'Target framework: express, fastify, koa', 'express')
  .option('-o, --output <path>', 'Output file path (default: stdout)')
  .action((specPath: string, opts: any) => {
    try {
      const resolvedPath = path.resolve(specPath);
      if (!fs.existsSync(resolvedPath)) {
        console.error(chalk.red(`File not found: ${resolvedPath}`));
        process.exit(1);
      }

      const content = fs.readFileSync(resolvedPath, 'utf-8');
      const yaml = require('js-yaml');
      const spec = resolvedPath.endsWith('.json')
        ? JSON.parse(content)
        : yaml.load(content);

      const validFrameworks = ['express', 'fastify', 'koa'];
      if (!validFrameworks.includes(opts.framework)) {
        console.error(chalk.red(`Invalid framework "${opts.framework}". Use: ${validFrameworks.join(', ')}`));
        process.exit(1);
      }

      const stubs = generateRouteStubs(spec, opts.framework);

      if (opts.output) {
        const outputPath = path.resolve(opts.output);
        fs.writeFileSync(outputPath, stubs, 'utf-8');
        console.log(chalk.green(`Route stubs written to: ${outputPath}`));
      } else {
        console.log(stubs);
      }
    } catch (err: any) {
      console.error(chalk.red(`Error: ${err.message}`));
      process.exit(1);
    }
  });

// ─── HELPERS ───────────────────────────────────────────────────────────────────

function getMethodColor(method: string): (s: string) => string {
  switch (method.toUpperCase()) {
    case 'GET': return chalk.green;
    case 'POST': return chalk.blue;
    case 'PUT': return chalk.yellow;
    case 'PATCH': return chalk.magenta;
    case 'DELETE': return chalk.red;
    case 'OPTIONS': return chalk.cyan;
    case 'HEAD': return chalk.gray;
    default: return chalk.white;
  }
}

// ─── RUN ───────────────────────────────────────────────────────────────────────

program.parse(process.argv);

if (!process.argv.slice(2).length) {
  program.outputHelp();
}
