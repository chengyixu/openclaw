#!/usr/bin/env node

import { startRecorder } from './recorder';
import { startReplayer } from './replayer';
import { runDiff } from './differ';
import { generateTypes } from './typegen';
import { c } from './colors';

const VERSION = '2.0.0';

function usage(): void {
  console.log(`
  ${c.bgCyan(' api-mock ')} v${VERSION}
  ${c.dim('Record real API responses and replay them as a mock server.')}

  ${c.bold('USAGE')}

    ${c.green('api-mock record')} <target-url>  ${c.dim('Proxy requests, save responses')}
    ${c.green('api-mock replay')} <directory>   ${c.dim('Serve saved responses as mock server')}
    ${c.green('api-mock diff')}   <old> <new>   ${c.dim('Show API changes between recordings')}
    ${c.green('api-mock types')}  <directory>   ${c.dim('Generate TypeScript types from recordings')}

  ${c.bold('RECORD OPTIONS')}

    ${c.dim('-p, --port <n>')}     Proxy port (default: 8080)
    ${c.dim('-o, --output <dir>')} Output directory (default: ./recordings)

  ${c.bold('REPLAY OPTIONS')}

    ${c.dim('-p, --port <n>')}      Server port (default: 8080)
    ${c.dim('--delay <ms>')}        Add latency to responses (default: 0)
    ${c.dim('--fail-rate <0-1>')}   Randomly return 500s (default: 0)
    ${c.dim('--no-cors')}           Disable CORS headers

  ${c.bold('TYPES OPTIONS')}

    ${c.dim('-o, --output <file>')} Output .ts file (default: stdout)

  ${c.bold('EXAMPLES')}

    ${c.dim('# Record GitHub API calls')}
    api-mock record https://api.github.com -p 3000

    ${c.dim('# Replay saved recordings with 200ms delay')}
    api-mock replay ./recordings --delay 200

    ${c.dim('# Compare two sets of recordings')}
    api-mock diff ./recordings-v1 ./recordings-v2

    ${c.dim('# Generate TypeScript types')}
    api-mock types ./recordings -o src/api-types.ts
`);
}

function parseArgs(args: string[]): { command: string; positional: string[]; flags: Record<string, string> } {
  const command = args[0] || '';
  const positional: string[] = [];
  const flags: Record<string, string> = {};

  let i = 1;
  while (i < args.length) {
    const arg = args[i];
    if (arg.startsWith('--no-')) {
      flags[arg.slice(2)] = 'false';
      i++;
    } else if (arg.startsWith('--')) {
      const key = arg.slice(2);
      if (i + 1 < args.length && !args[i + 1].startsWith('-')) {
        flags[key] = args[i + 1];
        i += 2;
      } else {
        flags[key] = 'true';
        i++;
      }
    } else if (arg.startsWith('-') && arg.length === 2) {
      const key = arg.slice(1);
      if (i + 1 < args.length && !args[i + 1].startsWith('-')) {
        flags[key] = args[i + 1];
        i += 2;
      } else {
        flags[key] = 'true';
        i++;
      }
    } else {
      positional.push(arg);
      i++;
    }
  }

  return { command, positional, flags };
}

function main(): void {
  const args = process.argv.slice(2);

  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    usage();
    process.exit(0);
  }

  if (args.includes('--version') || args.includes('-v')) {
    console.log(VERSION);
    process.exit(0);
  }

  const { command, positional, flags } = parseArgs(args);
  const port = parseInt(flags['p'] || flags['port'] || '8080', 10);

  switch (command) {
    case 'record': {
      const target = positional[0];
      if (!target) {
        console.error(c.red('Error: target URL is required.'));
        console.error(c.dim('Usage: api-mock record <target-url>'));
        process.exit(1);
      }

      // Validate URL
      try {
        new URL(target);
      } catch {
        console.error(c.red(`Error: invalid URL "${target}"`));
        process.exit(1);
      }

      const output = flags['o'] || flags['output'] || './recordings';
      startRecorder({ target, port, output });
      break;
    }

    case 'replay': {
      const dir = positional[0];
      if (!dir) {
        console.error(c.red('Error: recordings directory is required.'));
        console.error(c.dim('Usage: api-mock replay <directory>'));
        process.exit(1);
      }

      const delay = parseInt(flags['delay'] || '0', 10);
      const failRate = parseFloat(flags['fail-rate'] || '0');
      const cors = flags['no-cors'] !== 'false';

      if (failRate < 0 || failRate > 1) {
        console.error(c.red('Error: --fail-rate must be between 0 and 1'));
        process.exit(1);
      }

      startReplayer({ dir, port, delay, failRate, cors });
      break;
    }

    case 'diff': {
      const oldDir = positional[0];
      const newDir = positional[1];
      if (!oldDir || !newDir) {
        console.error(c.red('Error: two directories are required.'));
        console.error(c.dim('Usage: api-mock diff <old-dir> <new-dir>'));
        process.exit(1);
      }
      runDiff(oldDir, newDir);
      break;
    }

    case 'types': {
      const dir = positional[0];
      if (!dir) {
        console.error(c.red('Error: recordings directory is required.'));
        console.error(c.dim('Usage: api-mock types <directory>'));
        process.exit(1);
      }
      const outFile = flags['o'] || flags['output'] || undefined;
      generateTypes(dir, outFile);
      break;
    }

    default:
      console.error(c.red(`Unknown command: ${command}`));
      usage();
      process.exit(1);
  }
}

main();
