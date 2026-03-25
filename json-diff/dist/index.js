#!/usr/bin/env node
/**
 * jsondiff — Compare JSON files with beautiful structural diffs.
 *
 * Usage:
 *   jsondiff a.json b.json
 *   jsondiff a.json b.json --ignore "$.timestamp"
 *   jsondiff a.json b.json --sort-keys
 *   jsondiff a.json b.json --changes-only
 *   jsondiff a.json b.json --format patch
 *   jsondiff a.json b.json --format unified
 *   jsondiff a.jsonl b.jsonl --jsonl
 *   cat api1.json | jsondiff - api2.json
 *   jsondiff --quiet a.json b.json  (exit 0=identical, 1=different)
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { program } from 'commander';
import { diff, diffJsonl, summarize } from './differ.js';
import { formatPretty, formatJSON, formatCompact, formatUnified, formatJsonlPretty } from './formatter.js';
import { formatJsonPatch } from './patch.js';
const VERSION = '1.1.0';
program
    .name('jsondiff')
    .description('Compare JSON files with beautiful structural diffs')
    .version(VERSION)
    .argument('<file1>', 'First JSON file (use "-" for stdin)')
    .argument('<file2>', 'Second JSON file')
    .option('-f, --format <type>', 'Output format: pretty (default), json, compact, patch, unified', 'pretty')
    .option('--ignore <paths...>', 'Ignore specific JSON paths (e.g., "$.timestamp" "$.meta.version")')
    .option('--sort-keys', 'Sort object keys before comparing')
    .option('--changes-only', 'Show only changed values (no headers or summary)')
    .option('--jsonl', 'Treat inputs as JSONL (newline-delimited JSON), compare line by line')
    .option('--filter <types>', 'Show only specific change types (comma-separated: added,removed,changed,type_changed)')
    .option('--path <prefix>', 'Only show changes under this JSON path prefix')
    .option('--no-color', 'Disable colored output')
    .option('-v, --verbose', 'Show detailed info for type changes')
    .option('-q, --quiet', 'Exit code only: 0 if identical, 1 if different (no output)')
    .addHelpText('after', `
Examples:
  $ jsondiff package.json package-new.json
  $ jsondiff --format patch old.json new.json > patch.json
  $ jsondiff --format unified old.json new.json
  $ jsondiff --ignore "$.timestamp" "$.meta.id" a.json b.json
  $ jsondiff --sort-keys a.json b.json
  $ jsondiff --changes-only a.json b.json
  $ jsondiff --jsonl data1.jsonl data2.jsonl
  $ jsondiff --quiet a.json b.json && echo "identical" || echo "different"
  $ cat data.json | jsondiff - expected.json

Output formats:
  pretty   Color-coded structural diff (default)
  json     Raw JSON array of changes
  compact  One line per change
  patch    JSON Patch (RFC 6902)
  unified  Unified diff (like git diff)

Exit codes:
  0  Files are identical
  1  Files are different
  2  Error (invalid JSON, missing file, etc.)`)
    .action(async (file1, file2, options) => {
    try {
        const diffOpts = {
            ignorePaths: options.ignore,
            sortKeys: options.sortKeys,
        };
        // JSONL mode
        if (options.jsonl) {
            const contentA = loadRaw(file1);
            const contentB = loadRaw(file2);
            const results = diffJsonl(contentA, contentB, diffOpts);
            if (options.quiet) {
                process.exit(results.length > 0 ? 1 : 0);
            }
            if (options.format === 'json') {
                console.log(JSON.stringify(results, null, 2));
            }
            else {
                console.log(formatJsonlPretty(results, {
                    noColor: options.color === false,
                }));
            }
            process.exit(results.length > 0 ? 1 : 0);
            return;
        }
        const json1 = loadJSON(file1);
        const json2 = loadJSON(file2);
        let changes = diff(json1, json2, diffOpts);
        // Apply path filter
        if (options.path) {
            const prefix = options.path;
            changes = changes.filter(c => c.path.startsWith(prefix));
        }
        // Apply type filter
        if (options.filter) {
            const types = new Set(options.filter.split(',').map(t => t.trim()));
            changes = changes.filter(c => types.has(c.type));
        }
        // Quiet mode
        if (options.quiet) {
            process.exit(changes.length > 0 ? 1 : 0);
        }
        const summary = summarize(changes);
        const noColor = options.color === false;
        // Format output
        let output;
        switch (options.format) {
            case 'json':
                output = formatJSON(changes);
                break;
            case 'compact':
                output = formatCompact(changes);
                break;
            case 'patch':
                output = formatJsonPatch(changes);
                break;
            case 'unified':
                output = formatUnified(json1, json2, file1, file2, { noColor });
                break;
            default:
                if (options.changesOnly) {
                    output = formatCompact(changes);
                }
                else {
                    output = formatPretty(changes, summary, {
                        noColor,
                        verbose: options.verbose,
                    });
                }
        }
        if (output)
            console.log(output);
        process.exit(changes.length > 0 ? 1 : 0);
    }
    catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`Error: ${msg}`);
        process.exit(2);
    }
});
function loadRaw(filePath) {
    if (filePath === '-') {
        try {
            return readFileSync(0, 'utf-8');
        }
        catch {
            throw new Error('Failed to read from stdin. Pipe data or use a file path.');
        }
    }
    const resolved = resolve(filePath);
    try {
        return readFileSync(resolved, 'utf-8');
    }
    catch {
        throw new Error(`Cannot read file: ${resolved}`);
    }
}
function loadJSON(filePath) {
    const raw = loadRaw(filePath);
    try {
        return JSON.parse(raw);
    }
    catch {
        throw new Error(`Invalid JSON in ${filePath === '-' ? 'stdin' : filePath}`);
    }
}
program.parse();
