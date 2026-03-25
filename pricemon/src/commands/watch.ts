import chalk from 'chalk';
import { getAllItems } from '../store';
import { checkItem } from './check';

export async function watchCommand(options: {
  interval?: string;
}): Promise<void> {
  const intervalMinutes = parseInt(options.interval || '5', 10);
  const intervalMs = intervalMinutes * 60 * 1000;

  const items = getAllItems();
  if (items.length === 0) {
    console.log(
      chalk.yellow('No items tracked. Use "pricemon add" to add one.')
    );
    return;
  }

  console.log(
    chalk.cyan(
      `Watching ${items.length} item(s) every ${intervalMinutes} minute(s). Press Ctrl+C to stop.\n`
    )
  );

  // Initial check
  await runCheck();

  // Set up interval
  const timer = setInterval(runCheck, intervalMs);

  // Handle graceful shutdown
  process.on('SIGINT', () => {
    clearInterval(timer);
    console.log(chalk.gray('\nStopped watching.'));
    process.exit(0);
  });

  process.on('SIGTERM', () => {
    clearInterval(timer);
    process.exit(0);
  });
}

async function runCheck(): Promise<void> {
  const items = getAllItems();
  const now = new Date().toLocaleString();
  console.log(chalk.gray(`\n[${now}] Checking ${items.length} item(s)...`));

  for (const item of items) {
    await checkItem(item, true);
  }
}
