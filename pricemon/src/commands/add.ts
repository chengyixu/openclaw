import { randomUUID } from 'crypto';
import chalk from 'chalk';
import { addItem } from '../store';
import { fetchPrice } from '../fetcher';
import { TrackedItem } from '../types';

export async function addCommand(
  url: string,
  options: { selector: string; name?: string; cdp?: boolean }
): Promise<void> {
  const name = options.name || url;
  const selector = options.selector;
  const useCDP = options.cdp || false;

  console.log(chalk.cyan(`Adding "${name}"...`));
  console.log(chalk.gray(`URL: ${url}`));
  console.log(chalk.gray(`Selector: ${selector}`));

  // Try to fetch current price
  let spinner;
  try {
    const ora = require('ora');
    spinner = ora('Fetching current price...').start();
  } catch {
    console.log('Fetching current price...');
  }

  const result = await fetchPrice(url, selector, useCDP);

  const item: TrackedItem = {
    id: randomUUID(),
    name,
    url,
    selector,
    currentPrice: result.price,
    previousPrice: null,
    lastChecked: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    history: result.price
      ? [{ price: result.price, timestamp: new Date().toISOString() }]
      : [],
    useCDP,
  };

  addItem(item);

  if (spinner) {
    if (result.price) {
      spinner.succeed(
        chalk.green(`Added "${name}" — current price: ${result.price}`)
      );
    } else {
      spinner.warn(
        chalk.yellow(
          `Added "${name}" — could not fetch initial price (${result.error}). Will retry on next check.`
        )
      );
    }
  } else {
    if (result.price) {
      console.log(
        chalk.green(`Added "${name}" — current price: ${result.price}`)
      );
    } else {
      console.log(
        chalk.yellow(
          `Added "${name}" — could not fetch initial price (${result.error}). Will retry on next check.`
        )
      );
    }
  }

  console.log(chalk.gray(`Method: ${result.method}`));
  console.log(chalk.gray(`ID: ${item.id}`));
}
