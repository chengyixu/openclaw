import { color, c, header, hasFlag, parseFlag } from '../utils';
import { execSync } from 'child_process';

export function run(args: string[]): void {
  const image = args[0];
  const command = args[1];

  if (!image) {
    console.error(color(c.red, 'Usage: dockerutil run <image> [command]'));
    console.error(color(c.dim, '  Example: dockerutil run node:18 "npm test"'));
    console.error(color(c.dim, '  Example: dockerutil run python:3.11 "python -c \\"print(1+1)\\""'));
    console.error(color(c.dim, '  Example: dockerutil run ubuntu "cat /etc/os-release"'));
    process.exit(1);
  }

  const rm = !hasFlag(args.slice(1), 'keep');
  const volume = parseFlag(args.slice(1), 'volume') || parseFlag(args.slice(1), 'v');
  const env = parseFlag(args.slice(1), 'env') || parseFlag(args.slice(1), 'e');
  const workdir = parseFlag(args.slice(1), 'workdir') || parseFlag(args.slice(1), 'w');

  header(`Quick Run: ${image}`);

  let dockerCmd = 'docker run';
  if (rm) dockerCmd += ' --rm';
  dockerCmd += ' -it';
  if (volume) dockerCmd += ` -v "${volume}"`;
  if (env) dockerCmd += ` -e "${env}"`;
  if (workdir) dockerCmd += ` -w "${workdir}"`;
  dockerCmd += ` ${image}`;
  if (command) dockerCmd += ` sh -c "${command.replace(/"/g, '\\"')}"`;

  console.log(color(c.dim, `  $ ${dockerCmd}`));
  console.log();

  try {
    execSync(dockerCmd, {
      stdio: 'inherit',
      maxBuffer: 50 * 1024 * 1024,
    });
  } catch (err: any) {
    if (err.status) {
      process.exit(err.status);
    }
  }
}
