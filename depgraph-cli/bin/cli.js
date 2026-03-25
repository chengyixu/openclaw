#!/usr/bin/env node
import { program } from 'commander';
import chalk from 'chalk';
import { readFileSync, existsSync } from 'fs';
import { resolve, join } from 'path';
import { execSync } from 'child_process';

function readPkg(dir) {
  const p = join(dir, 'package.json');
  if (!existsSync(p)) return null;
  try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; }
}

function getInstalledVersion(name, rootDir) {
  try {
    const pkgPath = join(rootDir, 'node_modules', name, 'package.json');
    if (existsSync(pkgPath)) {
      const p = JSON.parse(readFileSync(pkgPath, 'utf8'));
      return p.version || '?';
    }
  } catch {}
  return null;
}

function printTree(deps, rootDir, prefix = '', depth = 0, maxDepth = 3, seen = new Set()) {
  if (depth > maxDepth) return;
  const entries = Object.entries(deps || {});
  entries.forEach(([name, range], i) => {
    const isLast = i === entries.length - 1;
    const connector = isLast ? '└── ' : '├── ';
    const installed = getInstalledVersion(name, rootDir);
    const versionStr = installed
      ? chalk.green(`v${installed}`) + chalk.gray(` (${range})`)
      : chalk.yellow(range) + chalk.red(' [not installed]');

    const circular = seen.has(name);
    const nameStr = circular ? chalk.red(name + ' (circular)') : chalk.cyan(name);
    console.log(prefix + connector + nameStr + ' ' + versionStr);

    if (!circular && installed && depth < maxDepth) {
      const subDir = join(rootDir, 'node_modules', name);
      const subPkg = readPkg(subDir);
      if (subPkg && subPkg.dependencies) {
        const childPrefix = prefix + (isLast ? '    ' : '│   ');
        const nextSeen = new Set(seen).add(name);
        printTree(subPkg.dependencies, rootDir, childPrefix, depth + 1, maxDepth, nextSeen);
      }
    }
  });
}

program
  .name('depgraph')
  .description('Visualize npm dependency graph as an ASCII tree with version info')
  .version('1.0.0')
  .option('-d, --dir <path>', 'Project directory (default: current directory)', '.')
  .option('--dev', 'Include devDependencies')
  .option('--depth <n>', 'Max depth to traverse', '2')
  .option('--flat', 'Show flat list instead of tree')
  .action((opts) => {
    const dir = resolve(opts.dir);
    const pkg = readPkg(dir);

    if (!pkg) {
      console.error(chalk.red(`No package.json found in: ${dir}`));
      process.exit(1);
    }

    const maxDepth = parseInt(opts.depth, 10) || 2;
    console.log(chalk.bold.white(`\n${pkg.name || 'project'}`) + chalk.gray(` v${pkg.version || '?'}`));
    console.log(chalk.gray(`Directory: ${dir}\n`));

    const deps = pkg.dependencies || {};
    const devDeps = opts.dev ? (pkg.devDependencies || {}) : {};
    const allDeps = { ...deps, ...devDeps };

    if (Object.keys(allDeps).length === 0) {
      console.log(chalk.yellow('No dependencies found.'));
      return;
    }

    if (opts.flat) {
      console.log(chalk.bold('Flat dependency list:\n'));
      Object.entries(allDeps).forEach(([name, range]) => {
        const installed = getInstalledVersion(name, dir);
        const vStr = installed ? chalk.green(`v${installed}`) : chalk.red('not installed');
        const devLabel = devDeps[name] ? chalk.gray(' [dev]') : '';
        console.log(`  ${chalk.cyan(name)}${devLabel} ${vStr} ${chalk.gray(`(${range})`)}`);
      });
    } else {
      if (Object.keys(deps).length > 0) {
        console.log(chalk.bold.blue('dependencies:'));
        printTree(deps, dir, '', 0, maxDepth);
      }
      if (Object.keys(devDeps).length > 0) {
        console.log(chalk.bold.magenta('\ndevDependencies:'));
        printTree(devDeps, dir, '', 0, maxDepth);
      }
    }

    const totalDirect = Object.keys(allDeps).length;
    let totalInstalled = 0;
    try {
      const nmPath = join(dir, 'node_modules');
      if (existsSync(nmPath)) {
        totalInstalled = execSync(`ls "${nmPath}" | wc -l`, { encoding: 'utf8' }).trim();
      }
    } catch {}

    console.log(chalk.gray(`\nDirect deps: ${totalDirect}${totalInstalled ? ` | Total installed in node_modules: ${totalInstalled}` : ''}`));
  });

program.parse();
