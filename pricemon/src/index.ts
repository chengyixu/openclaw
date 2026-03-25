#!/usr/bin/env node

import { Command } from 'commander';
import { addCommand } from './commands/add';
import { checkCommand } from './commands/check';
import { listCommand } from './commands/list';
import { removeCommand } from './commands/remove';
import { watchCommand } from './commands/watch';
import { historyCommand } from './commands/history';

const program = new Command();

program
  .name('pricemon')
  .description('Monitor prices on any website and get alerts on changes')
  .version('1.0.0');

program
  .command('add <url>')
  .description('Add a URL to track')
  .requiredOption('-s, --selector <selector>', 'CSS selector for the price element')
  .option('-n, --name <name>', 'Friendly name for this item')
  .option('--cdp', 'Force using Chrome CDP for this item', false)
  .action(async (url: string, options) => {
    try {
      await addCommand(url, options);
    } catch (err: any) {
      console.error(`Error: ${err.message}`);
      process.exit(1);
    }
  });

program
  .command('check')
  .description('Check prices for all tracked items')
  .action(async () => {
    try {
      await checkCommand();
    } catch (err: any) {
      console.error(`Error: ${err.message}`);
      process.exit(1);
    }
  });

program
  .command('list')
  .alias('ls')
  .description('List all tracked items')
  .action(() => {
    listCommand();
  });

program
  .command('remove <id>')
  .alias('rm')
  .description('Remove a tracked item by ID or name')
  .action((id: string) => {
    removeCommand(id);
  });

program
  .command('watch')
  .description('Continuously monitor prices with notifications')
  .option('-i, --interval <minutes>', 'Check interval in minutes', '5')
  .action(async (options) => {
    try {
      await watchCommand(options);
    } catch (err: any) {
      console.error(`Error: ${err.message}`);
      process.exit(1);
    }
  });

program
  .command('history <id>')
  .description('Show price history for an item')
  .action((id: string) => {
    historyCommand(id);
  });

program.parse();
