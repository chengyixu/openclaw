#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import { runTests } from './runner';
import { initTests } from './init';
import { snapshotCommand, listSnapshots, clearSnapshots } from './snapshot';

const pkg = require('../package.json');

const program = new Command();

program
  .name('clitest')
  .description('A testing framework for CLI tools. Define tests in YAML, run with snapshots, parallel execution, and TAP output.')
  .version(pkg.version);

// Run command
program
  .command('run <file>')
  .description('Run tests defined in a YAML file')
  .option('-n, --name <name>', 'Run only the test with this name')
  .option('-p, --parallel', 'Run tests in parallel', false)
  .option('-t, --tap', 'Output results in TAP format', false)
  .option('-v, --verbose', 'Show stdout/stderr for failed tests', false)
  .option('--timeout <ms>', 'Default timeout per test in ms', '30000')
  .option('--bail', 'Stop on first failure', false)
  .action(async (file: string, opts: any) => {
    try {
      const { exitCode } = await runTests(file, {
        filter: opts.name,
        parallel: opts.parallel,
        tap: opts.tap,
        verbose: opts.verbose,
        timeout: parseInt(opts.timeout, 10),
        bail: opts.bail,
      });
      process.exit(exitCode);
    } catch (err: any) {
      console.error(chalk.red(`Error: ${err.message}`));
      process.exit(2);
    }
  });

// Init command
program
  .command('init <tool>')
  .description('Generate a test YAML file by auto-discovering flags from a CLI tool')
  .option('-o, --output <file>', 'Output file path')
  .action((tool: string, opts: any) => {
    try {
      const outFile = initTests(tool, opts.output);
      console.log(chalk.green(`Test file generated: ${outFile}`));
      console.log(chalk.gray(`Run with: clitest run ${outFile}`));
    } catch (err: any) {
      console.error(chalk.red(`Error: ${err.message}`));
      process.exit(2);
    }
  });

// Snapshot command
program
  .command('snapshot <command...>')
  .description('Take or compare a snapshot of a command\'s output')
  .option('-u, --update', 'Update existing snapshot', false)
  .action((commandParts: string[], opts: any) => {
    const command = commandParts.join(' ');
    const result = snapshotCommand(command, opts.update);
    console.log(result.message);
    if (!result.passed) {
      process.exit(1);
    }
  });

// Snapshot list
program
  .command('snapshot-list')
  .description('List all saved snapshots')
  .action(() => {
    const commands = listSnapshots();
    if (commands.length === 0) {
      console.log(chalk.gray('No snapshots found.'));
    } else {
      console.log(chalk.bold('Saved snapshots:'));
      for (const cmd of commands) {
        console.log(`  ${cmd}`);
      }
    }
  });

// Snapshot clear
program
  .command('snapshot-clear')
  .description('Clear all saved snapshots')
  .action(() => {
    clearSnapshots();
    console.log(chalk.green('All snapshots cleared.'));
  });

program.parse();
