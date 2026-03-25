import { execSync } from 'child_process';
import { color, c, header, success, error as printError } from '../utils';
import * as fs from 'fs';
import * as path from 'path';

export function exportContainer(args: string[]): void {
  const container = args[0];
  const outputFile = args[1];

  if (!container || !outputFile) {
    console.error(color(c.red, 'Usage: dockerutil export <container> <output.tar>'));
    process.exit(1);
  }

  header(`Export: ${container}`);

  const resolvedPath = path.resolve(outputFile);
  const dir = path.dirname(resolvedPath);

  if (!fs.existsSync(dir)) {
    printError(`Directory does not exist: ${dir}`);
    process.exit(1);
  }

  console.log(color(c.yellow, `  Exporting container "${container}" to ${resolvedPath}...`));
  console.log();

  try {
    execSync(`docker export ${container} -o "${resolvedPath}"`, {
      stdio: 'inherit',
      maxBuffer: 50 * 1024 * 1024,
    });

    const stat = fs.statSync(resolvedPath);
    const sizeMB = (stat.size / 1024 / 1024).toFixed(1);

    success(`Exported to ${resolvedPath} (${sizeMB} MB)`);
    console.log();
  } catch (err: any) {
    printError(`Failed to export container: ${err.message || err}`);
    process.exit(1);
  }
}
