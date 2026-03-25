#!/usr/bin/env node

import * as fs from 'fs';
import * as path from 'path';
import chalk from 'chalk';
import { parseComposeFile, validateCompose, detectMissingEnvVars } from './parser';
import { renderFullVisualization, renderValidation, renderMissingEnvVars, renderSummary, renderDependencyTree, renderServicesTable, renderVolumesTable, renderNetworksTable } from './visualizer';
import { diffComposeFiles } from './differ';
import { generateMermaid } from './mermaid';

const VERSION = '1.0.0';

function printHelp(): void {
  console.log(`
${chalk.bold.cyan('compose-viz')} v${VERSION} ${chalk.gray('- Visualize Docker Compose files in the terminal')}

${chalk.bold('USAGE:')}
  compose-viz <file>                     ${chalk.gray('Visualize a compose file')}
  compose-viz diff <file1> <file2>       ${chalk.gray('Compare two compose files')}
  compose-viz --mermaid <file>           ${chalk.gray('Export Mermaid diagram')}
  compose-viz --validate <file>          ${chalk.gray('Validate compose file structure')}
  compose-viz --env-check <file>         ${chalk.gray('Check for missing env variables')}

${chalk.bold('OPTIONS:')}
  -h, --help                             ${chalk.gray('Show this help message')}
  -v, --version                          ${chalk.gray('Show version number')}
  --mermaid                              ${chalk.gray('Export as Mermaid diagram syntax')}
  --validate                             ${chalk.gray('Only run validation checks')}
  --env-check                            ${chalk.gray('Only check for missing env variables')}
  --no-color                             ${chalk.gray('Disable colored output')}
  --tree                                 ${chalk.gray('Show only the dependency tree')}
  --services                             ${chalk.gray('Show only the services table')}

${chalk.bold('SUPPORTED FILES:')}
  docker-compose.yml, docker-compose.yaml, compose.yml, compose.yaml

${chalk.bold('EXAMPLES:')}
  ${chalk.gray('$')} compose-viz docker-compose.yml
  ${chalk.gray('$')} compose-viz diff staging.yml production.yml
  ${chalk.gray('$')} compose-viz --mermaid docker-compose.yml > diagram.mmd
  ${chalk.gray('$')} compose-viz --validate compose.yaml
`);
}

function findComposeFile(): string | null {
  const candidates = [
    'docker-compose.yml',
    'docker-compose.yaml',
    'compose.yml',
    'compose.yaml',
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function main(): void {
  const args = process.argv.slice(2);

  if (args.length === 0) {
    // Try to auto-detect compose file
    const detected = findComposeFile();
    if (detected) {
      runVisualize(detected);
    } else {
      printHelp();
    }
    return;
  }

  // Parse flags
  const flags = new Set<string>();
  const positional: string[] = [];

  for (const arg of args) {
    if (arg.startsWith('-')) {
      flags.add(arg);
    } else {
      positional.push(arg);
    }
  }

  if (flags.has('-h') || flags.has('--help')) {
    printHelp();
    return;
  }

  if (flags.has('-v') || flags.has('--version')) {
    console.log(`compose-viz v${VERSION}`);
    return;
  }

  if (flags.has('--no-color')) {
    chalk.level = 0;
  }

  // Diff mode
  if (positional[0] === 'diff') {
    if (positional.length < 3) {
      console.error(chalk.red('Error: diff requires two files'));
      console.error(chalk.gray('Usage: compose-viz diff <file1> <file2>'));
      process.exit(1);
    }
    runDiff(positional[1], positional[2]);
    return;
  }

  // Determine file
  const file = positional[0] || findComposeFile();
  if (!file) {
    console.error(chalk.red('Error: No compose file specified and none auto-detected'));
    console.error(chalk.gray('Usage: compose-viz <docker-compose.yml>'));
    process.exit(1);
  }

  if (!fs.existsSync(file)) {
    console.error(chalk.red(`Error: File not found: ${file}`));
    process.exit(1);
  }

  // Mermaid export
  if (flags.has('--mermaid')) {
    runMermaid(file);
    return;
  }

  // Validate only
  if (flags.has('--validate')) {
    runValidate(file);
    return;
  }

  // Env check only
  if (flags.has('--env-check')) {
    runEnvCheck(file);
    return;
  }

  // Tree only
  if (flags.has('--tree')) {
    try {
      const compose = parseComposeFile(file);
      console.log(renderDependencyTree(compose));
    } catch (err: any) {
      console.error(chalk.red(`Error: ${err.message}`));
      process.exit(1);
    }
    return;
  }

  // Services only
  if (flags.has('--services')) {
    try {
      const compose = parseComposeFile(file);
      console.log(renderServicesTable(compose));
    } catch (err: any) {
      console.error(chalk.red(`Error: ${err.message}`));
      process.exit(1);
    }
    return;
  }

  // Full visualization
  runVisualize(file);
}

function runVisualize(file: string): void {
  try {
    const compose = parseComposeFile(file);
    const issues = validateCompose(compose);
    const missing = detectMissingEnvVars(compose);
    console.log(renderFullVisualization(compose, issues, missing));
  } catch (err: any) {
    console.error(chalk.red(`Error parsing compose file: ${err.message}`));
    process.exit(1);
  }
}

function runDiff(fileA: string, fileB: string): void {
  try {
    if (!fs.existsSync(fileA)) {
      console.error(chalk.red(`Error: File not found: ${fileA}`));
      process.exit(1);
    }
    if (!fs.existsSync(fileB)) {
      console.error(chalk.red(`Error: File not found: ${fileB}`));
      process.exit(1);
    }

    const composeA = parseComposeFile(fileA);
    const composeB = parseComposeFile(fileB);
    console.log(diffComposeFiles(composeA, composeB));
  } catch (err: any) {
    console.error(chalk.red(`Error: ${err.message}`));
    process.exit(1);
  }
}

function runMermaid(file: string): void {
  try {
    const compose = parseComposeFile(file);
    console.log(generateMermaid(compose));
  } catch (err: any) {
    console.error(chalk.red(`Error: ${err.message}`));
    process.exit(1);
  }
}

function runValidate(file: string): void {
  try {
    const compose = parseComposeFile(file);
    const issues = validateCompose(compose);
    console.log(renderValidation(issues));
    if (issues.some(i => i.level === 'error')) {
      process.exit(1);
    }
  } catch (err: any) {
    console.error(chalk.red(`Error: ${err.message}`));
    process.exit(1);
  }
}

function runEnvCheck(file: string): void {
  try {
    const compose = parseComposeFile(file);
    const missing = detectMissingEnvVars(compose);
    console.log(renderMissingEnvVars(missing));
    if (missing.length > 0) {
      process.exit(1);
    }
  } catch (err: any) {
    console.error(chalk.red(`Error: ${err.message}`));
    process.exit(1);
  }
}

main();
