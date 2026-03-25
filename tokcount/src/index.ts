#!/usr/bin/env node

import { Command } from 'commander';
import * as fs from 'fs';
import * as path from 'path';
import chalk from 'chalk';
import { countTokens, resolveModel, listModels } from './tokenizer';
import { estimateCost } from './cost';
import { formatTable, formatJson, formatCompare, formatCompareJson, FormattedOutput } from './formatter';
import { scanDirectory } from './scanner';

const pkg = require('../package.json');

const program = new Command();

program
  .name('tokcount')
  .description('Count tokens for LLM API usage estimation')
  .version(pkg.version)
  .enablePositionalOptions()
  .argument('[input]', 'Text string or file path to count tokens for')
  .option('-m, --model <model>', 'Model to use for tokenization', 'gpt-4')
  .option('-c, --cost', 'Show estimated API cost')
  .option('-j, --json', 'Output as JSON')
  .option('--models', 'List all supported models')
  .action(async (input: string | undefined, options: any) => {
    if (options.models) {
      printModels(options.json);
      return;
    }

    let text: string;
    let source: string;

    if (input) {
      // Check if input is a file path
      const resolved = path.resolve(input);
      if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
        text = fs.readFileSync(resolved, 'utf-8');
        source = resolved;
      } else {
        // Treat as literal text
        text = input;
        source = 'text';
      }
    } else {
      // Read from stdin
      text = await readStdin();
      if (!text.trim()) {
        console.error(chalk.red('Error: No input provided. Pass text, a file path, or pipe from stdin.'));
        console.error(chalk.gray('Usage: tokcount "Hello world"'));
        console.error(chalk.gray('       tokcount file.txt'));
        console.error(chalk.gray('       cat file.txt | tokcount'));
        process.exit(1);
      }
      source = 'stdin';
    }

    const result = countTokens(text, options.model);
    const cost = options.cost ? estimateCost(result.tokens, result.modelFamily) : undefined;

    const output: FormattedOutput = { result, cost, source };

    if (options.json) {
      console.log(formatJson(output));
    } else {
      console.log(formatTable(output));
    }
  });

// Scan subcommand
program
  .command('scan <directory>')
  .description('Scan a directory and count tokens for all text files')
  .option('-m, --model <model>', 'Model to use for tokenization', 'gpt-4')
  .option('-c, --cost', 'Show estimated API cost')
  .option('-j, --json', 'Output as JSON')
  .option('-s, --sort <field>', 'Sort by: tokens, words, name', 'tokens')
  .action((directory: string, options: any) => {
    const dirPath = path.resolve(directory);
    if (!fs.existsSync(dirPath)) {
      console.error(chalk.red(`Error: Directory not found: ${dirPath}`));
      process.exit(1);
    }

    const files = scanDirectory(dirPath);
    if (files.length === 0) {
      console.error(chalk.yellow('No text files found in the directory.'));
      process.exit(0);
    }

    const items: { source: string; result: ReturnType<typeof countTokens> }[] = [];

    for (const file of files) {
      try {
        const text = fs.readFileSync(file, 'utf-8');
        const result = countTokens(text, options.model);
        const relPath = path.relative(dirPath, file);
        items.push({ source: relPath, result });
      } catch {
        // Skip unreadable files
      }
    }

    // Sort
    if (options.sort === 'name') {
      items.sort((a, b) => a.source.localeCompare(b.source));
    } else if (options.sort === 'words') {
      items.sort((a, b) => b.result.words - a.result.words);
    } else {
      items.sort((a, b) => b.result.tokens - a.result.tokens);
    }

    if (options.json) {
      const totalTokens = items.reduce((s, i) => s + i.result.tokens, 0);
      const totalWords = items.reduce((s, i) => s + i.result.words, 0);
      const jsonOut: any = {
        directory: dirPath,
        model: options.model,
        fileCount: items.length,
        totalTokens,
        totalWords,
        files: items.map(i => ({
          path: i.source,
          tokens: i.result.tokens,
          words: i.result.words,
          characters: i.result.characters,
          lines: i.result.lines,
        })),
      };
      if (options.cost) {
        const cost = estimateCost(totalTokens, resolveModel(options.model));
        jsonOut.cost = {
          inputCost: cost.inputCost,
          outputCost: cost.outputCost,
        };
      }
      console.log(JSON.stringify(jsonOut, null, 2));
    } else {
      console.log('');
      console.log(chalk.bold.cyan(`  Directory Scan: ${dirPath}`));
      console.log(chalk.gray('  ' + '='.repeat(60)));
      console.log(`  ${chalk.gray('Files found:')} ${chalk.white(items.length.toString())}`);
      console.log(`  ${chalk.gray('Model:')} ${chalk.yellow(options.model)}`);
      console.log(chalk.gray('  ' + '-'.repeat(60)));
      console.log(`  ${chalk.gray('File'.padEnd(40))} ${chalk.gray('Tokens'.padStart(10))} ${chalk.gray('Words'.padStart(10))}`);
      console.log(chalk.gray('  ' + '-'.repeat(60)));

      for (const item of items) {
        const name = item.source.length > 38 ? '...' + item.source.slice(-35) : item.source;
        console.log(
          `  ${chalk.white(name.padEnd(40))} ${chalk.green(item.result.tokens.toLocaleString().padStart(10))} ${chalk.gray(item.result.words.toLocaleString().padStart(10))}`
        );
      }

      console.log(chalk.gray('  ' + '-'.repeat(60)));
      const totalTokens = items.reduce((s, i) => s + i.result.tokens, 0);
      const totalWords = items.reduce((s, i) => s + i.result.words, 0);
      console.log(
        `  ${chalk.bold('TOTAL'.padEnd(40))} ${chalk.bold.green(totalTokens.toLocaleString().padStart(10))} ${chalk.bold.gray(totalWords.toLocaleString().padStart(10))}`
      );

      if (options.cost) {
        const cost = estimateCost(totalTokens, resolveModel(options.model));
        console.log(chalk.gray('  ' + '-'.repeat(60)));
        console.log(`  ${chalk.gray('Input cost:')}  ${chalk.yellow(cost.totalCostInput)} ${chalk.gray(`($${cost.pricing.inputPerMillion}/1M tokens)`)}`);
        console.log(`  ${chalk.gray('Output cost:')} ${chalk.yellow(cost.totalCostOutput)} ${chalk.gray(`($${cost.pricing.outputPerMillion}/1M tokens)`)}`);
      }
      console.log('');
    }
  });

// Compare subcommand
program
  .command('compare <files...>')
  .description('Compare token counts between multiple files')
  .option('-m, --model <model>', 'Model to use for tokenization', 'gpt-4')
  .option('-j, --json', 'Output as JSON')
  .action((files: string[], options: any) => {
    const items: { source: string; result: ReturnType<typeof countTokens> }[] = [];

    for (const file of files) {
      const filePath = path.resolve(file);
      if (!fs.existsSync(filePath)) {
        console.error(chalk.red(`Error: File not found: ${filePath}`));
        process.exit(1);
      }
      const text = fs.readFileSync(filePath, 'utf-8');
      const result = countTokens(text, options.model);
      items.push({ source: path.basename(filePath), result });
    }

    if (options.json) {
      console.log(formatCompareJson(items));
    } else {
      console.log(formatCompare(items));
    }
  });

function printModels(json: boolean) {
  if (json) {
    const models = listModels();
    console.log(JSON.stringify({ models }, null, 2));
    return;
  }

  console.log('');
  console.log(chalk.bold.cyan('  Supported Models'));
  console.log(chalk.gray('  ' + '-'.repeat(40)));

  const families: Record<string, string[]> = {};
  const models = listModels();
  for (const m of models) {
    const family = resolveModel(m);
    if (!families[family]) families[family] = [];
    families[family].push(m);
  }

  for (const [family, aliases] of Object.entries(families)) {
    console.log(`  ${chalk.yellow(family)}: ${chalk.gray(aliases.join(', '))}`);
  }
  console.log('');
}

function readStdin(): Promise<string> {
  return new Promise((resolve) => {
    if (process.stdin.isTTY) {
      resolve('');
      return;
    }

    let data = '';
    process.stdin.setEncoding('utf-8');
    process.stdin.on('data', (chunk) => { data += chunk; });
    process.stdin.on('end', () => { resolve(data); });
  });
}

program.parse();
