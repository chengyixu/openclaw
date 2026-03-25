#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import * as fs from 'fs';
import { testRegex, formatTestResult, matchAll, generateRegex, benchmarkRegex } from './tester';
import { explainRegex } from './explainer';
import { showPattern, showAllPatterns, listPatterns } from './patterns';
import { startRepl } from './repl';

const program = new Command();

program
  .name('regexlab')
  .description('Test, debug, and explain regular expressions from the terminal')
  .version('1.0.0');

// ── test ──
program
  .command('test <pattern> <input>')
  .description('Test if a regex matches an input string')
  .option('-f, --flags <flags>', 'Regex flags (e.g., "gi")', '')
  .option('--flavor <flavor>', 'Regex flavor: js or python', 'js')
  .action((pattern: string, input: string, opts: { flags: string; flavor: string }) => {
    try {
      if (opts.flavor === 'python') {
        console.log(chalk.dim('Note: Running in JavaScript mode. Python-specific syntax may differ.'));
      }
      const result = testRegex(pattern, input, opts.flags);
      console.log(formatTestResult(result));
    } catch (e: any) {
      console.error(chalk.red(`Error: ${e.message}`));
      process.exit(1);
    }
  });

// ── match ──
program
  .command('match <pattern> [input]')
  .description('Find all matches with groups in input (or stdin)')
  .option('-f, --flags <flags>', 'Regex flags (e.g., "gi")', '')
  .option('--flavor <flavor>', 'Regex flavor: js or python', 'js')
  .action(async (pattern: string, input: string | undefined, opts: { flags: string; flavor: string }) => {
    try {
      let text: string;
      if (input) {
        text = input;
      } else if (!process.stdin.isTTY) {
        // Read from stdin
        text = await readStdin();
      } else {
        console.error(chalk.red('Error: No input provided. Pipe input or provide as argument.'));
        console.error(chalk.dim('Usage: regexlab match "pattern" "input"'));
        console.error(chalk.dim('   or: echo "input" | regexlab match "pattern"'));
        process.exit(1);
        return;
      }

      if (opts.flavor === 'python') {
        console.log(chalk.dim('Note: Running in JavaScript mode. Python-specific syntax may differ.'));
      }

      const result = testRegex(pattern, text, opts.flags);
      console.log(formatTestResult(result));
    } catch (e: any) {
      console.error(chalk.red(`Error: ${e.message}`));
      process.exit(1);
    }
  });

// ── explain ──
program
  .command('explain <pattern>')
  .description('Explain a regex pattern in plain English')
  .action((pattern: string) => {
    try {
      console.log(explainRegex(pattern));
    } catch (e: any) {
      console.error(chalk.red(`Error: ${e.message}`));
      process.exit(1);
    }
  });

// ── patterns ──
program
  .command('patterns [name]')
  .description('Show common regex patterns (email, url, ip, phone, date, etc.)')
  .action((name?: string) => {
    if (name) {
      console.log(showPattern(name));
    } else {
      console.log(showAllPatterns());
    }
  });

// ── gen ──
program
  .command('gen <examples...>')
  .description('Generate regex from example strings')
  .action((examples: string[]) => {
    console.log(generateRegex(examples));
  });

// ── bench ──
program
  .command('bench <pattern>')
  .description('Benchmark regex performance')
  .option('-i, --input <file>', 'Input file to benchmark against')
  .option('-t, --text <text>', 'Input text to benchmark against')
  .option('-n, --iterations <n>', 'Number of iterations', '10000')
  .action(async (pattern: string, opts: { input?: string; text?: string; iterations: string }) => {
    try {
      let text: string;
      if (opts.input) {
        if (!fs.existsSync(opts.input)) {
          console.error(chalk.red(`File not found: ${opts.input}`));
          process.exit(1);
        }
        text = fs.readFileSync(opts.input, 'utf-8');
      } else if (opts.text) {
        text = opts.text;
      } else if (!process.stdin.isTTY) {
        text = await readStdin();
      } else {
        // Default test string
        text = 'The quick brown fox jumps over 42 lazy dogs at 3.14 PM on 2026-03-20. Contact: admin@example.com or call +1-555-123-4567. Visit https://example.com/path?q=test&page=1 for details.';
        console.log(chalk.dim('No input provided, using default test string.\n'));
      }

      const iterations = parseInt(opts.iterations, 10) || 10000;
      console.log(benchmarkRegex(pattern, text, iterations));
    } catch (e: any) {
      console.error(chalk.red(`Error: ${e.message}`));
      process.exit(1);
    }
  });

// ── repl ──
program
  .command('repl')
  .description('Start interactive REPL mode')
  .option('--flavor <flavor>', 'Regex flavor: js or python', 'js')
  .action((opts: { flavor: string }) => {
    startRepl(opts.flavor);
  });

// ── replace ──
program
  .command('replace <pattern> <replacement> [input]')
  .description('Replace matches in input with replacement string')
  .option('-f, --flags <flags>', 'Regex flags (e.g., "gi")', 'g')
  .action(async (pattern: string, replacement: string, input: string | undefined, opts: { flags: string }) => {
    try {
      let text: string;
      if (input) {
        text = input;
      } else if (!process.stdin.isTTY) {
        text = await readStdin();
      } else {
        console.error(chalk.red('Error: No input provided.'));
        process.exit(1);
        return;
      }

      const re = new RegExp(pattern, opts.flags);
      const result = text.replace(re, replacement);

      console.log(chalk.bold.cyan('Regex Replace\n'));
      console.log(chalk.white('Pattern:     ') + chalk.yellow(`/${pattern}/${opts.flags}`));
      console.log(chalk.white('Replacement: ') + chalk.green(`"${replacement}"`));
      console.log(chalk.white('Before:      ') + chalk.dim(text));
      console.log(chalk.white('After:       ') + chalk.white(result));
    } catch (e: any) {
      console.error(chalk.red(`Error: ${e.message}`));
      process.exit(1);
    }
  });

// ── validate ──
program
  .command('validate <pattern>')
  .description('Check if a regex pattern is valid')
  .option('-f, --flags <flags>', 'Regex flags', '')
  .action((pattern: string, opts: { flags: string }) => {
    try {
      new RegExp(pattern, opts.flags);
      console.log(chalk.green.bold('VALID') + chalk.dim(` — /${pattern}/${opts.flags} is a valid regex`));
    } catch (e: any) {
      console.log(chalk.red.bold('INVALID') + chalk.dim(` — ${e.message}`));
      process.exit(1);
    }
  });

// Handle no command — show help
program.action(() => {
  program.help();
});

function readStdin(): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';
    process.stdin.setEncoding('utf-8');
    process.stdin.on('data', (chunk) => { data += chunk; });
    process.stdin.on('end', () => resolve(data));
    process.stdin.on('error', reject);
  });
}

program.parse(process.argv);
