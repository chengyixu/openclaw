import { readInput } from '../parser';
import { printTable } from '../formatter';

export async function viewCommand(file: string | undefined): Promise<void> {
  const data = await readInput(file);
  printTable(data);
}
