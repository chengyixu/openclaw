#!/usr/bin/env node
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const commander_1 = require("commander");
const validator_1 = require("./validator");
const linter_1 = require("./linter");
const formatter_1 = require("./formatter");
const differ_1 = require("./differ");
const converter_1 = require("./converter");
const schema_validator_1 = require("./schema-validator");
const glob_resolver_1 = require("./glob-resolver");
const program = new commander_1.Command();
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
    .action(async (files, opts) => {
    const resolved = await (0, glob_resolver_1.resolveGlobs)(files);
    if (resolved.length === 0) {
        printError('No files matched the given pattern(s)', opts.json);
        process.exit(1);
    }
    const results = [];
    let hasErrors = false;
    for (const file of resolved) {
        const result = (0, validator_1.validateFile)(file);
        results.push(result);
        if (!result.valid)
            hasErrors = true;
    }
    if (opts.json) {
        console.log(JSON.stringify(results, null, 2));
    }
    else {
        for (const result of results) {
            if (result.valid) {
                console.log(`\x1b[32m\u2713\x1b[0m ${result.file}: valid`);
            }
            else {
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
    if (hasErrors && opts.ci)
        process.exit(1);
    if (hasErrors)
        process.exit(1);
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
    .action(async (files, opts) => {
    const resolved = await (0, glob_resolver_1.resolveGlobs)(files);
    if (resolved.length === 0) {
        printError('No files matched the given pattern(s)', opts.json);
        process.exit(1);
    }
    const results = [];
    let hasIssues = false;
    for (const file of resolved) {
        const result = (0, linter_1.lintFile)(file, {
            indentation: parseInt(opts.indent || '2', 10),
            maxLineLength: parseInt(opts.maxLineLength || '120', 10),
        });
        results.push(result);
        if (result.issues.length > 0)
            hasIssues = true;
    }
    if (opts.json) {
        console.log(JSON.stringify(results, null, 2));
    }
    else {
        for (const result of results) {
            if (result.issues.length === 0) {
                console.log(`\x1b[32m\u2713\x1b[0m ${result.file}: clean`);
            }
            else {
                console.log(`\x1b[33m!\x1b[0m ${result.file}: ${result.issues.length} issue(s)`);
                for (const issue of result.issues) {
                    printIssue(issue);
                }
            }
        }
        const totalIssues = results.reduce((sum, r) => sum + r.issues.length, 0);
        console.log(`\n${totalIssues} issue(s) found in ${results.length} file(s)`);
    }
    if (hasIssues && opts.ci)
        process.exit(1);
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
    .action(async (files, opts) => {
    const resolved = await (0, glob_resolver_1.resolveGlobs)(files);
    if (resolved.length === 0) {
        printError('No files matched the given pattern(s)', opts.json);
        process.exit(1);
    }
    const results = [];
    for (const file of resolved) {
        try {
            const formatted = (0, formatter_1.formatFile)(file, {
                inPlace: opts.inPlace,
                indent: parseInt(opts.indent || '2', 10),
                lineWidth: parseInt(opts.lineWidth || '120', 10),
                singleQuote: opts.singleQuote,
                sortKeys: opts.sortKeys,
            });
            if (opts.inPlace) {
                console.log(`\x1b[32m\u2713\x1b[0m ${file}: formatted`);
            }
            else if (opts.json) {
                results.push({ file, formatted });
            }
            else {
                if (resolved.length > 1) {
                    console.log(`--- ${file} ---`);
                }
                process.stdout.write(formatted);
            }
        }
        catch (e) {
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
    .action((file1, file2, opts) => {
    try {
        const result = (0, differ_1.diffFiles)(file1, file2);
        if (opts.json) {
            console.log(JSON.stringify(result, null, 2));
        }
        else {
            if (result.identical) {
                console.log('\x1b[32mFiles are structurally identical\x1b[0m');
            }
            else {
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
        if (!result.identical && opts.ci)
            process.exit(1);
    }
    catch (e) {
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
    .action((file, opts) => {
    const target = opts.to.toLowerCase();
    if (target !== 'json' && target !== 'yaml') {
        console.error('Target format must be "json" or "yaml"');
        process.exit(1);
    }
    try {
        const result = (0, converter_1.convertFile)(file, target, opts.output);
        if (opts.output) {
            console.log(`\x1b[32m\u2713\x1b[0m Converted ${file} -> ${opts.output}`);
        }
        else if (opts.json) {
            console.log(JSON.stringify({ file, target, output: result }, null, 2));
        }
        else {
            process.stdout.write(result);
        }
    }
    catch (e) {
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
    .action((file, opts) => {
    const result = (0, schema_validator_1.validateWithSchema)(file, opts.schema);
    if (opts.json) {
        console.log(JSON.stringify(result, null, 2));
    }
    else {
        if (result.valid) {
            console.log(`\x1b[32m\u2713\x1b[0m ${result.file}: valid against schema`);
        }
        else {
            console.log(`\x1b[31m\u2717\x1b[0m ${result.file}: schema validation failed`);
            for (const err of result.errors) {
                printIssue(err);
            }
        }
    }
    if (!result.valid && opts.ci)
        process.exit(1);
    if (!result.valid)
        process.exit(1);
});
// ---- helpers ----
function printIssue(issue) {
    const color = issue.severity === 'error' ? '\x1b[31m' : '\x1b[33m';
    const reset = '\x1b[0m';
    const location = issue.line > 0 ? `${issue.line}:${issue.column}` : '';
    console.log(`  ${color}${issue.severity}${reset} ${location} ${issue.rule}: ${issue.message}`);
}
function printError(message, json) {
    if (json) {
        console.log(JSON.stringify({ error: message }));
    }
    else {
        console.error(`\x1b[31mError:\x1b[0m ${message}`);
    }
}
function formatValue(val) {
    if (val === null || val === undefined)
        return 'null';
    if (typeof val === 'object')
        return JSON.stringify(val);
    return String(val);
}
program.parse();
//# sourceMappingURL=index.js.map