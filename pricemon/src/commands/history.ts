import chalk from 'chalk';
import { getAllItems } from '../store';

export function historyCommand(idOrName: string): void {
  const items = getAllItems();

  // Try matching by ID first
  let found = items.find((i) => i.id === idOrName);

  // Then try by name (case-insensitive partial match)
  if (!found) {
    found = items.find((i) =>
      i.name.toLowerCase().includes(idOrName.toLowerCase())
    );
  }

  if (!found) {
    console.log(chalk.red(`No item found matching "${idOrName}".`));
    console.log(chalk.gray('Use "pricemon list" to see all tracked items.'));
    return;
  }

  console.log(chalk.cyan(`\nPrice History: ${found.name}\n`));
  console.log(chalk.gray(`URL: ${found.url}`));
  console.log(chalk.gray(`Selector: ${found.selector}\n`));

  if (!found.history || found.history.length === 0) {
    console.log(chalk.yellow('No price history recorded yet.'));
    return;
  }

  for (let i = 0; i < found.history.length; i++) {
    const entry = found.history[i];
    const date = new Date(entry.timestamp).toLocaleString();
    const prev = i > 0 ? found.history[i - 1].price : null;
    const changed = prev && prev !== entry.price;

    if (changed) {
      console.log(
        `  ${chalk.gray(date)}  ${chalk.yellow(prev + ' → ' + entry.price)}`
      );
    } else {
      console.log(`  ${chalk.gray(date)}  ${chalk.green(entry.price)}`);
    }
  }

  console.log();
}
