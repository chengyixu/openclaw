#!/usr/bin/env node

import { CliOptions } from './types';
import { runHealthCheck } from './runner';
import { formatReport } from './formatter';

const VERSION = '1.0.0';

const HELP = `
  ncheck — Node.js Project Health Check

  Usage:
    ncheck [path] [options]

  Arguments:
    path              Path to Node.js project (default: current directory)

  Options:
    --json            Output results as JSON
    --ci              CI mode: exit with code 1 if health score < C (70)
    --verbose, -v     Show detailed check information
    --help, -h        Show this help message
    --version         Show version number

  Examples:
    ncheck                    Check current project
    ncheck ./my-app           Check specific project
    ncheck --json             Output as JSON
    ncheck --ci               Fail CI if health is poor
    ncheck --verbose          Show all details
    ncheck ./my-app --ci -v   Check project in CI with verbose output

  Checks performed:
    - package.json quality (name, version, description, etc.)
    - Essential scripts (test, build, lint)
    - Recommended scripts (start, dev, format, etc.)
    - Node.js version compatibility (.nvmrc, engines.node)
    - Lock file presence and consistency
    - Outdated dependencies
    - Security vulnerabilities (npm audit)
    - TypeScript configuration (tsconfig.json strictness)
    - License (SPDX identifier + LICENSE file)
    - Git repository and .gitignore
    - CI/CD configuration (GitHub Actions, etc.)

  Health Grades:
    A (90-100)  Excellent
    B (80-89)   Good
    C (70-79)   Fair
    D (60-69)   Poor
    F (0-59)    Critical
`;

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    json: false,
    ci: false,
    verbose: false,
    help: false,
    version: false,
    path: '.',
  };

  const args = argv.slice(2); // skip node and script path
  let pathSet = false;

  for (const arg of args) {
    switch (arg) {
      case '--json':
        options.json = true;
        break;
      case '--ci':
        options.ci = true;
        break;
      case '--verbose':
      case '-v':
        options.verbose = true;
        break;
      case '--help':
      case '-h':
        options.help = true;
        break;
      case '--version':
        options.version = true;
        break;
      default:
        if (!arg.startsWith('-') && !pathSet) {
          options.path = arg;
          pathSet = true;
        } else if (arg.startsWith('-')) {
          console.error(`Unknown option: ${arg}`);
          console.error('Run "ncheck --help" for usage information.');
          process.exit(1);
        }
    }
  }

  return options;
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv);

  if (options.help) {
    console.log(HELP);
    process.exit(0);
  }

  if (options.version) {
    console.log(`ncheck v${VERSION}`);
    process.exit(0);
  }

  try {
    const report = await runHealthCheck(options.path);

    if (options.json) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      const output = formatReport(report, options.verbose || options.ci);
      console.log(output);
    }

    // CI mode: exit 1 if grade < C
    if (options.ci && report.totalScore < 70) {
      process.exit(1);
    }

    process.exit(0);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (options.json) {
      console.error(JSON.stringify({ error: message }));
    } else {
      console.error(`Error: ${message}`);
    }
    process.exit(1);
  }
}

main();
