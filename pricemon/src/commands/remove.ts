import chalk from 'chalk';
import { getAllItems, removeItem } from '../store';

export function removeCommand(idOrName: string): void {
  const items = getAllItems();

  // Try matching by ID first
  let found = items.find((i) => i.id === idOrName);

  // Then try by name (case-insensitive partial match)
  if (!found) {
    found = items.find(
      (i) => i.name.toLowerCase().includes(idOrName.toLowerCase())
    );
  }

  if (!found) {
    console.log(chalk.red(`No item found matching "${idOrName}".`));
    console.log(chalk.gray('Use "pricemon list" to see all tracked items.'));
    return;
  }

  const removed = removeItem(found.id);
  if (removed) {
    console.log(chalk.green(`Removed "${found.name}" (${found.id}).`));
  } else {
    console.log(chalk.red('Failed to remove item.'));
  }
}
