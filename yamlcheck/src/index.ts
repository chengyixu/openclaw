#!/usr/bin/env node

import { Command } from 'commander';
import { validateFile } from './validator';
import { lintFile } from './linter';
import { formatFile } from './formatter';
import { diffFiles } from './differ';
import { convertFile, ConvertTarget } from './converter';
import { validateWithSchema } from './schema-validator';
import { resolveGlobs } from './glob-resolver';
import { LintIssue, ValidateResult, LintResult, DiffResult } from './types';

const program = new Command();

program
  .name('yamlcheck')
  .description('Validate, lint, format, diff, and convert YAML files')
  .version('1.0.0');

// ---- validate ----
program
  .command('validate')
  .description('Check YAML files for syntax errors')
  .argument('<files...>', 'YAML files to validate (supports globs)')
  .option('--json', 'Output results as JSON')
  .option('--ci', 'Exit with code 1 on any error')
  .action(async (files: string[], opts: { json?: boolean; ci?: boolean }) => {
    const resolved = await resolveGlobs(files);
    if (resolved.length === 0) {
      printError('No files matched the given pattern(s)', opts.json);
      process.exit(1);
    }

    const results: ValidateResult[] = [];
    let hasErrors = false;

    for (const file of resolved) {
      const result = validateFile(file);
      results.push(result);
      if (!result.valid) hasErrors = true;
    }

    if (opts.json) {
      console.log(JSON.stringify(results, null, 2));
    } else {
      for (const result of results) {
        if (result.valid) {
          console.log(`\x1b[32m\u2713\x1b[0m ${result.file}: valid`);
        } else {
          console.log(`\x1b[31m\u2717\x1b[0m ${result.file}: invalid`);
          for (const err of result.errors) {
            printIssue(err);
          }
        }
      }
      const total = results.length;
      const passed = results.filter(r => r.valid).length;
      console.log(`\n${passed}/${total} files valid`);
    }

    if (hasErrors && opts.ci) process.exit(1);
    if (hasErrors) process.exit(1);
  });

// ---- lint ----
program
  .command('lint')
  .description('Run style checks on YAML files')
  .argument('<files...>', 'YAML files to lint (supports globs)')
  .option('--indent <n>', 'Expected indentation width', '2')
  .option('--max-line-length <n>', 'Maximum line length', '120')
  .option('--json', 'Output results as JSON')
  .option('--ci', 'Exit with code 1 on any issue')
  .action(async (files: string[], opts: { indent?: string; maxLineLength?: string; json?: boolean; ci?: boolean }) => {
    const resolved = await resolveGlobs(files);
    if (resolved.length === 0) {
      printError('No files matched the given pattern(s)', opts.json);
      process.exit(1);
    }

    const results: LintResult[] = [];
    let hasIssues = false;

    for (const file of resolved) {
      const result = lintFile(file, {
        indentation: parseInt(opts.indent || '2', 10),
        maxLineLength: parseInt(opts.maxLineLength || '120', 10),
      });
      results.push(result);
      if (result.issues.length > 0) hasIssues = true;
    }

    if (opts.json) {
      console.log(JSON.stringify(results, null, 2));
    } else {
      for (const result of results) {
        if (result.issues.length === 0) {
          console.log(`\x1b[32m\u2713\x1b[0m ${result.file}: clean`);
        } else {
          console.log(`\x1b[33m!\x1b[0m ${result.file}: ${result.issues.length} issue(s)`);
          for (const issue of result.issues) {
            printIssue(issue);
          }
        }
      }
      const totalIssues = results.reduce((sum, r) => sum + r.issues.length, 0);
      console.log(`\n${totalIssues} issue(s) found in ${results.length} file(s)`);
    }

    if (hasIssues && opts.ci) process.exit(1);
  });

// ---- format ----
program
  .command('format')
  .description('Auto-fix YAML formatting')
  .argument('<files...>', 'YAML files to format (supports globs)')
  .option('-i, --in-place', 'Write formatted output back to file')
  .option('--indent <n>', 'Indentation width', '2')
  .option('--line-width <n>', 'Line width', '120')
  .option('--single-quote', 'Use single quotes')
  .option('--sort-keys', 'Sort object keys alphabetically')
  .option('--json', 'Output results as JSON')
  .action(async (files: string[], opts: {
    inPlace?: boolean; indent?: string; lineWidth?: string;
    singleQuote?: boolean; sortKeys?: boolean; json?: boolean;
  }) => {
    const resolved = await resolveGlobs(files);
    if (resolved.length === 0) {
      printError('No files matched the given pattern(s)', opts.json);
      process.exit(1);
    }

    const results: { file: string; formatted: string }[] = [];

    for (const file of resolved) {
      try {
        const formatted = formatFile(file, {
          inPlace: opts.inPlace,
          indent: parseInt(opts.indent || '2', 10),
          lineWidth: parseInt(opts.lineWidth || '120', 10),
          singleQuote: opts.singleQuote,
          sortKeys: opts.sortKeys,
        });

        if (opts.inPlace) {
          console.log(`\x1b[32m\u2713\x1b[0m ${file}: formatted`);
        } else if (opts.json) {
          results.push({ file, formatted });
        } else {
          if (resolved.length > 1) {
            console.log(`--- ${file} ---`);
          }
          process.stdout.write(formatted);
        }
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : String(e);
        console.error(`\x1b[31m\u2717\x1b[0m ${file}: ${msg}`);
        process.exit(1);
      }
    }

    if (opts.json && results.length > 0) {
      console.log(JSON.stringify(results, null, 2));
    }
  });

// ---- diff ----
program
  .command('diff')
  .description('Structural comparison of two YAML files')
  .argument('<file1>', 'First YAML file')
  .argument('<file2>', 'Second YAML file')
  .option('--json', 'Output results as JSON')
  .option('--ci', 'Exit with code 1 if files differ')
  .action((file1: string, file2: string, opts: { json?: boolean; ci?: boolean }) => {
    try {
      const result: DiffResult = diffFiles(file1, file2);

      if (opts.json) {
        console.log(JSON.stringify(result, null, 2));
      } else {
        if (result.identical) {
          console.log('\x1b[32mFiles are structurally identical\x1b[0m');
        } else {
          console.log(`Found ${result.differences.length} difference(s):\n`);
          for (const diff of result.differences) {
            switch (diff.type) {
              case 'added':
                console.log(`  \x1b[32m+ ${diff.path}\x1b[0m: ${formatValue(diff.newValue)}`);
                break;
              case 'removed':
                console.log(`  \x1b[31m- ${diff.path}\x1b[0m: ${formatValue(diff.oldValue)}`);
                break;
              case 'changed':
                console.log(`  \x1b[33m~ ${diff.path}\x1b[0m: ${formatValue(diff.oldValue)} -> ${formatValue(diff.newValue)}`);
                break;
            }
          }
        }
      }

      if (!result.identical && opts.ci) process.exit(1);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(`\x1b[31mError:\x1b[0m ${msg}`);
      process.exit(1);
    }
  });

// ---- convert ----
program
  .command('convert')
  .description('Convert between YAML and JSON')
  .argument('<file>', 'File to convert')
  .requiredOption('--to <format>', 'Target format: json or yaml')
  .option('-o, --output <path>', 'Output file path')
  .option('--json', 'Output results as JSON')
  .action((file: string, opts: { to: string; output?: string; json?: boolean }) => {
    const target = opts.to.toLowerCase() as ConvertTarget;
    if (target !== 'json' && target !== 'yaml') {
      console.error('Target format must be "json" or "yaml"');
      process.exit(1);
    }

    try {
      const result = convertFile(file, target, opts.output);

      if (opts.output) {
        console.log(`\x1b[32m\u2713\x1b[0m Converted ${file} -> ${opts.output}`);
      } else if (opts.json) {
        console.log(JSON.stringify({ file, target, output: result }, null, 2));
      } else {
        process.stdout.write(result);
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(`\x1b[31mError:\x1b[0m ${msg}`);
      process.exit(1);
    }
  });

// ---- schema ----
program
  .command('schema')
  .description('Validate YAML against a JSON Schema')
  .argument('<file>', 'YAML file to validate')
  .requiredOption('--schema <path>', 'Path to JSON Schema file')
  .option('--json', 'Output results as JSON')
  .option('--ci', 'Exit with code 1 on validation errors')
  .action((file: string, opts: { schema: string; json?: boolean; ci?: boolean }) => {
    const result = validateWithSchema(file, opts.schema);

    if (opts.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      if (result.valid) {
        console.log(`\x1b[32m\u2713\x1b[0m ${result.file}: valid against schema`);
      } else {
        console.log(`\x1b[31m\u2717\x1b[0m ${result.file}: schema validation failed`);
        for (const err of result.errors) {
          printIssue(err);
        }
      }
    }

    if (!result.valid && opts.ci) process.exit(1);
    if (!result.valid) process.exit(1);
  });

// ---- helpers ----

function printIssue(issue: LintIssue): void {
  const color = issue.severity === 'error' ? '\x1b[31m' : '\x1b[33m';
  const reset = '\x1b[0m';
  const location = issue.line > 0 ? `${issue.line}:${issue.column}` : '';
  console.log(`  ${color}${issue.severity}${reset} ${location} ${issue.rule}: ${issue.message}`);
}

function printError(message: string, json?: boolean): void {
  if (json) {
    console.log(JSON.stringify({ error: message }));
  } else {
    console.error(`\x1b[31mError:\x1b[0m ${message}`);
  }
}

function formatValue(val: unknown): string {
  if (val === null || val === undefined) return 'null';
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
}

program.parse();
