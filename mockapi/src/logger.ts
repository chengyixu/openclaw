import chalk from 'chalk';

const methodColors: Record<string, (s: string) => string> = {
  GET: chalk.green,
  POST: chalk.yellow,
  PUT: chalk.blue,
  PATCH: chalk.cyan,
  DELETE: chalk.red,
  OPTIONS: chalk.gray,
  HEAD: chalk.gray,
};

export function logRequest(
  method: string,
  url: string,
  statusCode: number,
  durationMs: number
): void {
  const colorFn = methodColors[method] || chalk.white;
  const statusColor =
    statusCode >= 400 ? chalk.red : statusCode >= 300 ? chalk.yellow : chalk.green;

  const timestamp = new Date().toISOString().replace('T', ' ').replace('Z', '');
  const paddedMethod = method.padEnd(7);

  console.log(
    `${chalk.gray(timestamp)}  ${colorFn(paddedMethod)} ${url} ${statusColor(
      String(statusCode)
    )} ${chalk.gray(`${durationMs}ms`)}`
  );
}

export function logInfo(message: string): void {
  console.log(chalk.cyan('  info ') + message);
}

export function logSuccess(message: string): void {
  console.log(chalk.green('  done ') + message);
}

export function logError(message: string): void {
  console.error(chalk.red(' error ') + message);
}

export function logWarn(message: string): void {
  console.log(chalk.yellow('  warn ') + message);
}

export function logBanner(port: number, resources: string[]): void {
  console.log('');
  console.log(chalk.bold.cyan('  mockapi') + chalk.gray(' v1.0.0'));
  console.log('');
  console.log(chalk.gray('  Server running at ') + chalk.bold(`http://localhost:${port}`));
  console.log('');

  if (resources.length > 0) {
    console.log(chalk.gray('  Resources:'));
    for (const r of resources) {
      console.log(
        chalk.gray('    ') +
          chalk.green('GET') +
          chalk.gray(', ') +
          chalk.yellow('POST') +
          chalk.gray(', ') +
          chalk.blue('PUT') +
          chalk.gray(', ') +
          chalk.red('DELETE') +
          chalk.gray('  /') +
          chalk.white(r)
      );
    }
    console.log('');
  }

  console.log(chalk.gray('  Press Ctrl+C to stop'));
  console.log('');
}
