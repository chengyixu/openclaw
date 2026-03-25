import { readInput } from '../parser';

export async function countCommand(file: string | undefined): Promise<void> {
  const data = await readInput(file);
  console.log(data.rows.length);
}
