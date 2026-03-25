import { glob } from 'glob';

export async function resolveGlobs(patterns: string[]): Promise<string[]> {
  const files: Set<string> = new Set();

  for (const pattern of patterns) {
    const matches = await glob(pattern, { nodir: true });
    for (const match of matches) {
      files.add(match);
    }
  }

  return Array.from(files).sort();
}
