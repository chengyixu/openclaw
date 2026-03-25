#!/usr/bin/env node

import { Command } from 'commander';
import * as fs from 'fs';
import * as path from 'path';
import { TypeGenerator, GeneratorOptions } from './generator';
import { readJsonFile, readJsonUrl, readStdin, isUrl, expandGlobs } from './reader';

const program = new Command();

program
  .name('tsgen')
  .description('Generate TypeScript types from JSON data')
  .version('1.0.0');

program
  .command('types [sources...]')
  .description('Generate TypeScript interfaces from JSON sources (files, URLs, or stdin)')
  .option('-n, --name <name>', 'Name for the root type', 'Root')
  .option('-o, --output <file>', 'Write output to a file instead of stdout')
  .option('-e, --export', 'Add export keyword to all interfaces', false)
  .option('-a, --arrays <mode>', 'Array item type inference: "first" or "union"', 'first')
  .option('--merge', 'Merge multiple JSON files to detect optional fields', false)
  .action(async (sources: string[], opts) => {
    try {
      const generatorOptions: Partial<GeneratorOptions> = {
        rootName: opts.name,
        exportKeyword: opts.export,
        arrayMode: opts.arrays as 'first' | 'union',
      };

      const generator = new TypeGenerator(generatorOptions);
      const results: Array<{ source: string; data: unknown }> = [];

      // Check for stdin data
      const stdinResult = await readStdin();
      if (stdinResult) {
        results.push(stdinResult);
      }

      // Process file/URL sources
      if (sources && sources.length > 0) {
        const expanded = expandGlobs(sources);

        for (const src of expanded) {
          if (isUrl(src)) {
            const result = await readJsonUrl(src);
            results.push(result);
          } else {
            const result = readJsonFile(src);
            results.push(result);
          }
        }
      }

      if (results.length === 0) {
        console.error('Error: No JSON input provided.');
        console.error('Usage: tsgen types <file|url> or pipe JSON via stdin');
        process.exit(1);
      }

      let output: string;

      if (opts.merge || results.length > 1) {
        // Merge mode: combine all samples for optional field detection
        if (results.length > 1 && !opts.merge) {
          // Multiple files without --merge: generate separate types
          const parts: string[] = [];
          for (const result of results) {
            const baseName = getTypeName(result.source, opts.name);
            const gen = new TypeGenerator({ ...generatorOptions, rootName: baseName });
            const singleOutput = gen.generate([result.data]);
            parts.push(`// Source: ${result.source}\n${singleOutput}`);
          }
          output = parts.join('\n');
        } else {
          output = generator.generate(results.map(r => r.data));
        }
      } else {
        output = generator.generate([results[0].data]);
      }

      if (opts.output) {
        const outPath = path.resolve(opts.output);
        fs.writeFileSync(outPath, output, 'utf-8');
        console.log(`Types written to ${outPath}`);
      } else {
        process.stdout.write(output);
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`Error: ${message}`);
      process.exit(1);
    }
  });

// Default: show help
program.parse(process.argv);

if (!process.argv.slice(2).length) {
  program.outputHelp();
}

/**
 * Derive a type name from a file path or URL.
 */
function getTypeName(source: string, fallback: string): string {
  if (source === 'stdin') return fallback;

  let basename: string;
  if (isUrl(source)) {
    const urlPath = new URL(source).pathname;
    basename = path.basename(urlPath) || 'ApiResponse';
  } else {
    basename = path.basename(source, path.extname(source));
  }

  // PascalCase
  return basename
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join('') || fallback;
}
