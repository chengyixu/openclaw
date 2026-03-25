#!/usr/bin/env node

import { Command } from 'commander';
import ora from 'ora';
import path from 'path';
import {
  getPackageSize,
  getPackageTree,
  getVersionHistory,
  analyzeLocalProject,
  getAlternatives,
  getAlternativesWithSizes,
  PackageSize,
} from './api';
import {
  printPackageSize,
  printCompareTable,
  printTree,
  printHistory,
  printLocalAnalysis,
  printAlternatives,
  printBudgetCheck,
  formatBytes,
  parseBytes,
} from './format';

const program = new Command();

program
  .name('pkgsize')
  .description('Check npm package install and bundle sizes before adding dependencies')
  .version('1.0.0');

// Default command: check size of a package
program
  .argument('[package]', 'Package name to check (use "." for current project)')
  .option('--json', 'Output as JSON')
  .action(async (pkg: string | undefined, options: { json?: boolean }) => {
    if (!pkg) {
      program.help();
      return;
    }

    if (pkg === '.') {
      // Analyze local project
      const spinner = ora('Analyzing local project...').start();
      try {
        const result = await analyzeLocalProject(process.cwd());
        spinner.stop();
        if (options.json) {
          console.log(JSON.stringify(result, null, 2));
        } else {
          printLocalAnalysis(result.name, result.totalSize, result.deps);
        }
      } catch (err: any) {
        spinner.fail(err.message);
        process.exit(1);
      }
      return;
    }

    const spinner = ora(`Fetching size data for ${pkg}...`).start();
    try {
      const size = await getPackageSize(pkg);
      spinner.stop();
      if (options.json) {
        console.log(JSON.stringify(size, null, 2));
      } else {
        printPackageSize(size);
      }
    } catch (err: any) {
      spinner.fail(err.message);
      process.exit(1);
    }
  });

// Compare command
program
  .command('compare <packages...>')
  .description('Compare sizes of multiple packages side-by-side')
  .option('--json', 'Output as JSON')
  .action(async (packages: string[], options: { json?: boolean }) => {
    const spinner = ora(`Comparing ${packages.length} packages...`).start();
    try {
      const results: PackageSize[] = [];
      // Fetch in parallel
      const settled = await Promise.allSettled(packages.map((p) => getPackageSize(p)));
      for (let i = 0; i < settled.length; i++) {
        const r = settled[i];
        if (r.status === 'fulfilled') {
          results.push(r.value);
        } else {
          results.push({
            name: packages[i],
            version: 'error',
            installSize: 0,
            bundleSize: 0,
            gzipSize: 0,
            dependencyCount: 0,
          });
        }
      }
      spinner.stop();
      if (options.json) {
        console.log(JSON.stringify(results, null, 2));
      } else {
        printCompareTable(results);
      }
    } catch (err: any) {
      spinner.fail(err.message);
      process.exit(1);
    }
  });

// Tree command
program
  .command('tree <package>')
  .description('Show which sub-dependencies are heaviest')
  .option('--json', 'Output as JSON')
  .action(async (pkg: string, options: { json?: boolean }) => {
    const spinner = ora(`Building dependency tree for ${pkg}...`).start();
    try {
      const { depSizes } = await getPackageTree(pkg);
      spinner.stop();
      if (options.json) {
        console.log(JSON.stringify(depSizes, null, 2));
      } else {
        printTree(pkg, depSizes);
      }
    } catch (err: any) {
      spinner.fail(err.message);
      process.exit(1);
    }
  });

// History command
program
  .command('history <package>')
  .description('Show package size over recent versions')
  .option('-n, --count <number>', 'Number of versions to show', '10')
  .option('--json', 'Output as JSON')
  .action(async (pkg: string, options: { count?: string; json?: boolean }) => {
    const count = parseInt(options.count || '10', 10);
    const spinner = ora(`Fetching size history for ${pkg}...`).start();
    try {
      const versions = await getVersionHistory(pkg, count);
      spinner.stop();
      if (options.json) {
        console.log(JSON.stringify(versions, null, 2));
      } else {
        printHistory(pkg, versions);
      }
    } catch (err: any) {
      spinner.fail(err.message);
      process.exit(1);
    }
  });

// Budget command
program
  .command('budget <size>')
  .description('Check if current project fits within a size budget')
  .option('-a, --add <package>', 'Check if adding a package exceeds the budget')
  .option('--json', 'Output as JSON')
  .action(async (size: string, options: { add?: string; json?: boolean }) => {
    let budget: number;
    try {
      budget = parseBytes(size);
    } catch (err: any) {
      console.error(err.message);
      process.exit(1);
      return;
    }

    const spinner = ora('Calculating project size...').start();
    try {
      const project = await analyzeLocalProject(process.cwd());
      let addedPkg: PackageSize | null = null;

      if (options.add) {
        spinner.text = `Checking size of ${options.add}...`;
        addedPkg = await getPackageSize(options.add);
      }

      spinner.stop();

      if (options.json) {
        const result = {
          budget,
          currentSize: project.totalSize,
          package: addedPkg,
          newTotal: project.totalSize + (addedPkg?.gzipSize || 0),
          withinBudget: (project.totalSize + (addedPkg?.gzipSize || 0)) <= budget,
        };
        console.log(JSON.stringify(result, null, 2));
      } else {
        printBudgetCheck(budget, project.totalSize, addedPkg);
      }
    } catch (err: any) {
      spinner.fail(err.message);
      process.exit(1);
    }
  });

// Alternatives command
program
  .command('alternatives <package>')
  .alias('alt')
  .description('Suggest lighter alternatives to a package')
  .option('--json', 'Output as JSON')
  .action(async (pkg: string, options: { json?: boolean }) => {
    const staticAlts = getAlternatives(pkg);

    if (!staticAlts) {
      console.log('');
      console.log(`  No known alternatives for "${pkg}".`);
      console.log('  Try comparing manually: pkgsize compare pkg1 pkg2');
      console.log('');
      return;
    }

    const spinner = ora(`Finding alternatives for ${pkg}...`).start();
    try {
      const result = await getAlternativesWithSizes(pkg);
      spinner.stop();

      if (!result) {
        console.log('  Could not fetch size data.');
        return;
      }

      if (options.json) {
        console.log(JSON.stringify(result, null, 2));
      } else {
        printAlternatives(result.original, result.alternatives);
      }
    } catch (err: any) {
      spinner.fail(err.message);
      process.exit(1);
    }
  });

program.parse();
