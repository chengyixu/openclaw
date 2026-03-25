import chalk from 'chalk';
import { getAllItems } from '../store';

export function listCommand(): void {
  const items = getAllItems();

  if (items.length === 0) {
    console.log(chalk.yellow('No items tracked. Use "pricemon add" to add one.'));
    return;
  }

  console.log(chalk.cyan(`\nTracked Items (${items.length}):\n`));

  for (const item of items) {
    const priceStr = item.currentPrice
      ? chalk.green(item.currentPrice)
      : chalk.gray('(no price yet)');

    const changeStr =
      item.previousPrice && item.previousPrice !== item.currentPrice
        ? chalk.yellow(` (was: ${item.previousPrice})`)
        : '';

    const checkedStr = item.lastChecked
      ? chalk.gray(` — last checked: ${new Date(item.lastChecked).toLocaleString()}`)
      : '';

    const methodStr = item.useCDP ? chalk.gray(' [CDP]') : '';

    console.log(`  ${chalk.bold(item.name)} ${priceStr}${changeStr}${checkedStr}${methodStr}`);
    console.log(chalk.gray(`    URL: ${item.url}`));
    console.log(chalk.gray(`    Selector: ${item.selector}`));
    console.log(chalk.gray(`    ID: ${item.id}`));
    console.log();
  }
}
