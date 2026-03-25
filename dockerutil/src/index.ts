#!/usr/bin/env node

import { color, c } from './utils';
import { clean } from './commands/clean';
import { size } from './commands/size';
import { logs } from './commands/logs';
import { inspect } from './commands/inspect';
import { ports } from './commands/ports';
import { stats } from './commands/stats';
import { exportContainer } from './commands/export';
import { run } from './commands/run';

const VERSION = '1.0.0';

function showHelp(): void {
  console.log();
  console.log(color(c.bold + c.cyan, '  dockerutil') + color(c.dim, ` v${VERSION}`));
  console.log(color(c.dim, '  Docker helper utilities for developers'));
  console.log();
  console.log(color(c.bold, '  COMMANDS'));
  console.log();
  console.log(`    ${color(c.green, 'clean')}                              Remove stopped containers, dangling images, unused volumes`);
  console.log(`    ${color(c.green, 'size')}                               Show Docker disk usage breakdown`);
  console.log(`    ${color(c.green, 'logs')} ${color(c.dim, '<container>')} ${color(c.dim, '[--tail N] [--follow]')}  Pretty log output with color-coded levels`);
  console.log(`    ${color(c.green, 'inspect')} ${color(c.dim, '<container>')}                    Formatted container info`);
  console.log(`    ${color(c.green, 'ports')}                              Show all port mappings across containers`);
  console.log(`    ${color(c.green, 'stats')}                              Live resource usage table`);
  console.log(`    ${color(c.green, 'export')} ${color(c.dim, '<container> <output.tar>')}        Export container filesystem to tar`);
  console.log(`    ${color(c.green, 'run')} ${color(c.dim, '<image> [command]')}                  One-off container command`);
  console.log();
  console.log(color(c.bold, '  OPTIONS'));
  console.log();
  console.log(`    ${color(c.yellow, '--help, -h')}     Show this help`);
  console.log(`    ${color(c.yellow, '--version, -v')}  Show version`);
  console.log();
  console.log(color(c.bold, '  EXAMPLES'));
  console.log();
  console.log(color(c.dim, '    $ dockerutil clean'));
  console.log(color(c.dim, '    $ dockerutil size'));
  console.log(color(c.dim, '    $ dockerutil logs myapp --tail 50 --follow'));
  console.log(color(c.dim, '    $ dockerutil inspect mycontainer'));
  console.log(color(c.dim, '    $ dockerutil ports'));
  console.log(color(c.dim, '    $ dockerutil stats'));
  console.log(color(c.dim, '    $ dockerutil export mycontainer backup.tar'));
  console.log(color(c.dim, '    $ dockerutil run node:18 "npm test"'));
  console.log();
}

function main(): void {
  const args = process.argv.slice(2);
  const command = args[0];
  const restArgs = args.slice(1);

  if (!command || command === '--help' || command === '-h') {
    showHelp();
    process.exit(0);
  }

  if (command === '--version' || command === '-v') {
    console.log(`dockerutil v${VERSION}`);
    process.exit(0);
  }

  switch (command) {
    case 'clean':
      clean();
      break;
    case 'size':
      size();
      break;
    case 'logs':
      logs(restArgs);
      break;
    case 'inspect':
      inspect(restArgs);
      break;
    case 'ports':
      ports();
      break;
    case 'stats':
      stats();
      break;
    case 'export':
      exportContainer(restArgs);
      break;
    case 'run':
      run(restArgs);
      break;
    default:
      console.error(color(c.red, `  Unknown command: ${command}`));
      console.error(color(c.dim, '  Run "dockerutil --help" for usage'));
      process.exit(1);
  }
}

main();
