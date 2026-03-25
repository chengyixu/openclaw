#!/usr/bin/env node

import { parseArgs } from './cli';
import { startWatcher } from './watcher';
import { runCommand, cleanupProcess } from './runner';
import { colors, log } from './colors';

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));

  // Banner
  console.log('');
  log(colors.bold(colors.cyan('filewatch')) + colors.dim(' v1.0.0'));
  log(colors.dim(`Watching: ${options.patterns.join(', ')}`));
  log(colors.dim(`Command:  ${options.command} ${options.args.join(' ')}`));
  log(colors.dim(`Debounce: ${options.debounce}ms`));
  if (options.restart) log(colors.dim(`Mode:     restart (kills previous process)`));
  if (options.ignore.length > 0) log(colors.dim(`Ignoring: ${options.ignore.join(', ')}`));
  console.log('');

  let running = false;

  const runnerOptions = {
    command: options.command,
    args: options.args,
    restart: options.restart,
    clear: options.clear,
  };

  const executeCommand = async (changedFile: string | null) => {
    if (running && !options.restart) return;
    running = true;
    try {
      await runCommand(runnerOptions, changedFile);
    } catch (err: any) {
      log(colors.red(`Error: ${err.message}`));
    }
    running = false;
  };

  // Initial run
  if (options.initial) {
    log(colors.magenta('Running initial command...'));
    await executeCommand(null);
  }

  // Start watching
  const cleanup = startWatcher({
    patterns: options.patterns,
    ignorePatterns: options.ignore,
    debounceMs: options.debounce,
    onChange: (filePath: string) => {
      executeCommand(filePath);
    },
  });

  log(colors.green('Watching for changes... Press Ctrl+C to stop.'));
  console.log('');

  // Graceful shutdown
  const shutdown = () => {
    console.log('');
    log(colors.yellow('Shutting down...'));
    cleanup();
    cleanupProcess();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error(`Fatal error: ${err.message}`);
  process.exit(1);
});
