#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import * as fs from 'fs';
import * as path from 'path';
import { resolveTree, resolveFromPackageJson, readLocalPackageJson } from './resolver';
import { renderTree, treeToJson } from './tree';
import {
  findOutdated,
  findCircularDeps,
  findDuplicates,
  summarizeLicenses,
  formatCircularReport,
  formatDuplicateReport,
  formatLicenseReport,
  formatStats,
  diffPackageJsons,
  formatDiffReport,
} from './analyzer';

const pkg = require('../package.json');

const program = new Command();

program
  .name('depgraph')
  .version(pkg.version)
  .description('Visualize npm package dependency trees in the terminal')
  .argument('[package]', 'package name to analyze (reads local package.json if omitted)')
  .option('-d, --depth <n>', 'maximum depth to traverse', '3')
  .option('--outdated', 'highlight outdated dependencies in red')
  .option('--sizes', 'show bundle sizes for each dependency')
  .option('--duplicates', 'find duplicate dependencies')
  .option('--circular', 'detect circular dependencies')
  .option('--licenses', 'show license for each dependency')
  .option('--json', 'export output as JSON')
  .option('--dev', 'include devDependencies')
  .option('--no-color', 'disable colored output')
  .action(async (packageName: string | undefined, options: any) => {
    try {
      const maxDepth = parseInt(options.depth, 10) || 3;
      const useColor = options.color !== false;
      const log = options.json ? (...args: any[]) => process.stderr.write(args.join(' ') + '\n') : console.log;

      log(useColor ? chalk.bold.blue('\n  depgraph') + chalk.gray(` v${pkg.version}`) : `\n  depgraph v${pkg.version}`);
      log(useColor ? chalk.gray('  Resolving dependency tree...\n') : '  Resolving dependency tree...\n');

      const resolveOpts = {
        maxDepth,
        includeDev: !!options.dev,
        showSizes: !!options.sizes,
        showLicenses: !!options.licenses,
      };

      let tree;
      if (packageName) {
        tree = await resolveTree(packageName, undefined, resolveOpts);
      } else {
        tree = await resolveFromPackageJson(undefined, resolveOpts);
      }

      // Outdated check
      let outdatedMap = new Map<string, string>();
      if (options.outdated) {
        log(useColor ? chalk.gray('  Checking for outdated packages...') : '  Checking for outdated packages...');
        outdatedMap = await findOutdated(tree);
      }

      // JSON output
      if (options.json) {
        const jsonData = treeToJson(tree);
        console.log(JSON.stringify(jsonData, null, 2));
        return;
      }

      // Render tree
      const output = renderTree(tree, {
        showSizes: !!options.sizes,
        showLicenses: !!options.licenses,
        showOutdated: !!options.outdated,
        outdatedMap,
        useColor,
      });
      console.log(output);

      // Stats
      console.log(formatStats(tree, useColor));

      // Circular deps
      if (options.circular) {
        const circulars = findCircularDeps(tree);
        console.log(formatCircularReport(circulars, useColor));
      }

      // Duplicates
      if (options.duplicates) {
        const dupes = findDuplicates(tree);
        console.log(formatDuplicateReport(dupes, useColor));
      }

      // Licenses
      if (options.licenses) {
        const licSummary = summarizeLicenses(tree);
        console.log(formatLicenseReport(licSummary, useColor));
      }

      console.log('');
    } catch (err: any) {
      console.error(chalk.red(`\n  Error: ${err.message}\n`));
      process.exit(1);
    }
  });

// Diff subcommand
program
  .command('diff <file1> <file2>')
  .description('Compare dependencies between two package.json files')
  .option('--json', 'output as JSON')
  .option('--no-color', 'disable colored output')
  .action(async (file1: string, file2: string, options: any) => {
    try {
      const useColor = options.color !== false;

      const pkg1 = readLocalPackageJson(path.resolve(file1));
      const pkg2 = readLocalPackageJson(path.resolve(file2));

      if (!pkg1) {
        console.error(chalk.red(`Could not read ${file1}`));
        process.exit(1);
      }
      if (!pkg2) {
        console.error(chalk.red(`Could not read ${file2}`));
        process.exit(1);
      }

      console.log(useColor ? chalk.bold.blue('\n  depgraph diff\n') : '\n  depgraph diff\n');
      console.log(useColor ? `  ${chalk.gray('Comparing:')}` : '  Comparing:');
      console.log(useColor ? `  ${chalk.cyan(file1)}` : `  ${file1}`);
      console.log(useColor ? `  ${chalk.cyan(file2)}` : `  ${file2}`);

      const deps1 = { ...(pkg1.dependencies || {}), ...(pkg1.devDependencies || {}) };
      const deps2 = { ...(pkg2.dependencies || {}), ...(pkg2.devDependencies || {}) };

      const diff = diffPackageJsons(deps1, deps2);

      if (options.json) {
        console.log(JSON.stringify(diff, null, 2));
        return;
      }

      console.log(formatDiffReport(diff, useColor));
      console.log('');
    } catch (err: any) {
      console.error(chalk.red(`\n  Error: ${err.message}\n`));
      process.exit(1);
    }
  });

program.parse();
