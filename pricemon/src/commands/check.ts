import chalk from 'chalk';
import { getAllItems, updateItem } from '../store';
import { fetchPrice } from '../fetcher';
import { sendNotification } from '../notify';
import { TrackedItem } from '../types';

export async function checkCommand(): Promise<void> {
  const items = getAllItems();

  if (items.length === 0) {
    console.log(chalk.yellow('No items tracked. Use "pricemon add" to add one.'));
    return;
  }

  console.log(chalk.cyan(`Checking ${items.length} tracked item(s)...\n`));

  for (const item of items) {
    await checkItem(item);
  }
}

export async function checkItem(item: TrackedItem, notify: boolean = true): Promise<void> {
  process.stdout.write(chalk.gray(`  Checking "${item.name}"... `));

  const result = await fetchPrice(item.url, item.selector, item.useCDP);

  if (!result.price) {
    console.log(chalk.red(`FAILED (${result.error})`));
    return;
  }

  const oldPrice = item.currentPrice;
  const newPrice = result.price;
  const changed = oldPrice !== null && oldPrice !== newPrice;

  const history = item.history || [];
  history.push({ price: newPrice, timestamp: new Date().toISOString() });

  updateItem(item.id, {
    previousPrice: oldPrice,
    currentPrice: newPrice,
    lastChecked: new Date().toISOString(),
    history,
  });

  if (changed) {
    console.log(
      chalk.yellow(`CHANGED: ${oldPrice} → ${chalk.bold(newPrice)}`) +
        chalk.gray(` [${result.method}]`)
    );
    if (notify) {
      sendNotification(item, oldPrice!, newPrice);
    }
  } else {
    console.log(
      chalk.green(`${newPrice}`) +
        chalk.gray(` (unchanged) [${result.method}]`)
    );
  }
}
