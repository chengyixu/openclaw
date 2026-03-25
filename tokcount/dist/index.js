#!/usr/bin/env node
"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const commander_1 = require("commander");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const chalk_1 = __importDefault(require("chalk"));
const tokenizer_1 = require("./tokenizer");
const cost_1 = require("./cost");
const formatter_1 = require("./formatter");
const scanner_1 = require("./scanner");
const pkg = require('../package.json');
const program = new commander_1.Command();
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
    .action(async (input, options) => {
    if (options.models) {
        printModels(options.json);
        return;
    }
    let text;
    let source;
    if (input) {
        // Check if input is a file path
        const resolved = path.resolve(input);
        if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
            text = fs.readFileSync(resolved, 'utf-8');
            source = resolved;
        }
        else {
            // Treat as literal text
            text = input;
            source = 'text';
        }
    }
    else {
        // Read from stdin
        text = await readStdin();
        if (!text.trim()) {
            console.error(chalk_1.default.red('Error: No input provided. Pass text, a file path, or pipe from stdin.'));
            console.error(chalk_1.default.gray('Usage: tokcount "Hello world"'));
            console.error(chalk_1.default.gray('       tokcount file.txt'));
            console.error(chalk_1.default.gray('       cat file.txt | tokcount'));
            process.exit(1);
        }
        source = 'stdin';
    }
    const result = (0, tokenizer_1.countTokens)(text, options.model);
    const cost = options.cost ? (0, cost_1.estimateCost)(result.tokens, result.modelFamily) : undefined;
    const output = { result, cost, source };
    if (options.json) {
        console.log((0, formatter_1.formatJson)(output));
    }
    else {
        console.log((0, formatter_1.formatTable)(output));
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
    .action((directory, options) => {
    const dirPath = path.resolve(directory);
    if (!fs.existsSync(dirPath)) {
        console.error(chalk_1.default.red(`Error: Directory not found: ${dirPath}`));
        process.exit(1);
    }
    const files = (0, scanner_1.scanDirectory)(dirPath);
    if (files.length === 0) {
        console.error(chalk_1.default.yellow('No text files found in the directory.'));
        process.exit(0);
    }
    const items = [];
    for (const file of files) {
        try {
            const text = fs.readFileSync(file, 'utf-8');
            const result = (0, tokenizer_1.countTokens)(text, options.model);
            const relPath = path.relative(dirPath, file);
            items.push({ source: relPath, result });
        }
        catch {
            // Skip unreadable files
        }
    }
    // Sort
    if (options.sort === 'name') {
        items.sort((a, b) => a.source.localeCompare(b.source));
    }
    else if (options.sort === 'words') {
        items.sort((a, b) => b.result.words - a.result.words);
    }
    else {
        items.sort((a, b) => b.result.tokens - a.result.tokens);
    }
    if (options.json) {
        const totalTokens = items.reduce((s, i) => s + i.result.tokens, 0);
        const totalWords = items.reduce((s, i) => s + i.result.words, 0);
        const jsonOut = {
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
            const cost = (0, cost_1.estimateCost)(totalTokens, (0, tokenizer_1.resolveModel)(options.model));
            jsonOut.cost = {
                inputCost: cost.inputCost,
                outputCost: cost.outputCost,
            };
        }
        console.log(JSON.stringify(jsonOut, null, 2));
    }
    else {
        console.log('');
        console.log(chalk_1.default.bold.cyan(`  Directory Scan: ${dirPath}`));
        console.log(chalk_1.default.gray('  ' + '='.repeat(60)));
        console.log(`  ${chalk_1.default.gray('Files found:')} ${chalk_1.default.white(items.length.toString())}`);
        console.log(`  ${chalk_1.default.gray('Model:')} ${chalk_1.default.yellow(options.model)}`);
        console.log(chalk_1.default.gray('  ' + '-'.repeat(60)));
        console.log(`  ${chalk_1.default.gray('File'.padEnd(40))} ${chalk_1.default.gray('Tokens'.padStart(10))} ${chalk_1.default.gray('Words'.padStart(10))}`);
        console.log(chalk_1.default.gray('  ' + '-'.repeat(60)));
        for (const item of items) {
            const name = item.source.length > 38 ? '...' + item.source.slice(-35) : item.source;
            console.log(`  ${chalk_1.default.white(name.padEnd(40))} ${chalk_1.default.green(item.result.tokens.toLocaleString().padStart(10))} ${chalk_1.default.gray(item.result.words.toLocaleString().padStart(10))}`);
        }
        console.log(chalk_1.default.gray('  ' + '-'.repeat(60)));
        const totalTokens = items.reduce((s, i) => s + i.result.tokens, 0);
        const totalWords = items.reduce((s, i) => s + i.result.words, 0);
        console.log(`  ${chalk_1.default.bold('TOTAL'.padEnd(40))} ${chalk_1.default.bold.green(totalTokens.toLocaleString().padStart(10))} ${chalk_1.default.bold.gray(totalWords.toLocaleString().padStart(10))}`);
        if (options.cost) {
            const cost = (0, cost_1.estimateCost)(totalTokens, (0, tokenizer_1.resolveModel)(options.model));
            console.log(chalk_1.default.gray('  ' + '-'.repeat(60)));
            console.log(`  ${chalk_1.default.gray('Input cost:')}  ${chalk_1.default.yellow(cost.totalCostInput)} ${chalk_1.default.gray(`($${cost.pricing.inputPerMillion}/1M tokens)`)}`);
            console.log(`  ${chalk_1.default.gray('Output cost:')} ${chalk_1.default.yellow(cost.totalCostOutput)} ${chalk_1.default.gray(`($${cost.pricing.outputPerMillion}/1M tokens)`)}`);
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
    .action((files, options) => {
    const items = [];
    for (const file of files) {
        const filePath = path.resolve(file);
        if (!fs.existsSync(filePath)) {
            console.error(chalk_1.default.red(`Error: File not found: ${filePath}`));
            process.exit(1);
        }
        const text = fs.readFileSync(filePath, 'utf-8');
        const result = (0, tokenizer_1.countTokens)(text, options.model);
        items.push({ source: path.basename(filePath), result });
    }
    if (options.json) {
        console.log((0, formatter_1.formatCompareJson)(items));
    }
    else {
        console.log((0, formatter_1.formatCompare)(items));
    }
});
function printModels(json) {
    if (json) {
        const models = (0, tokenizer_1.listModels)();
        console.log(JSON.stringify({ models }, null, 2));
        return;
    }
    console.log('');
    console.log(chalk_1.default.bold.cyan('  Supported Models'));
    console.log(chalk_1.default.gray('  ' + '-'.repeat(40)));
    const families = {};
    const models = (0, tokenizer_1.listModels)();
    for (const m of models) {
        const family = (0, tokenizer_1.resolveModel)(m);
        if (!families[family])
            families[family] = [];
        families[family].push(m);
    }
    for (const [family, aliases] of Object.entries(families)) {
        console.log(`  ${chalk_1.default.yellow(family)}: ${chalk_1.default.gray(aliases.join(', '))}`);
    }
    console.log('');
}
function readStdin() {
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
//# sourceMappingURL=index.js.map