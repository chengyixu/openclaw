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
const chalk_1 = __importDefault(require("chalk"));
const fs = __importStar(require("fs"));
const tester_1 = require("./tester");
const explainer_1 = require("./explainer");
const patterns_1 = require("./patterns");
const repl_1 = require("./repl");
const program = new commander_1.Command();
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
    .action((pattern, input, opts) => {
    try {
        if (opts.flavor === 'python') {
            console.log(chalk_1.default.dim('Note: Running in JavaScript mode. Python-specific syntax may differ.'));
        }
        const result = (0, tester_1.testRegex)(pattern, input, opts.flags);
        console.log((0, tester_1.formatTestResult)(result));
    }
    catch (e) {
        console.error(chalk_1.default.red(`Error: ${e.message}`));
        process.exit(1);
    }
});
// ── match ──
program
    .command('match <pattern> [input]')
    .description('Find all matches with groups in input (or stdin)')
    .option('-f, --flags <flags>', 'Regex flags (e.g., "gi")', '')
    .option('--flavor <flavor>', 'Regex flavor: js or python', 'js')
    .action(async (pattern, input, opts) => {
    try {
        let text;
        if (input) {
            text = input;
        }
        else if (!process.stdin.isTTY) {
            // Read from stdin
            text = await readStdin();
        }
        else {
            console.error(chalk_1.default.red('Error: No input provided. Pipe input or provide as argument.'));
            console.error(chalk_1.default.dim('Usage: regexlab match "pattern" "input"'));
            console.error(chalk_1.default.dim('   or: echo "input" | regexlab match "pattern"'));
            process.exit(1);
            return;
        }
        if (opts.flavor === 'python') {
            console.log(chalk_1.default.dim('Note: Running in JavaScript mode. Python-specific syntax may differ.'));
        }
        const result = (0, tester_1.testRegex)(pattern, text, opts.flags);
        console.log((0, tester_1.formatTestResult)(result));
    }
    catch (e) {
        console.error(chalk_1.default.red(`Error: ${e.message}`));
        process.exit(1);
    }
});
// ── explain ──
program
    .command('explain <pattern>')
    .description('Explain a regex pattern in plain English')
    .action((pattern) => {
    try {
        console.log((0, explainer_1.explainRegex)(pattern));
    }
    catch (e) {
        console.error(chalk_1.default.red(`Error: ${e.message}`));
        process.exit(1);
    }
});
// ── patterns ──
program
    .command('patterns [name]')
    .description('Show common regex patterns (email, url, ip, phone, date, etc.)')
    .action((name) => {
    if (name) {
        console.log((0, patterns_1.showPattern)(name));
    }
    else {
        console.log((0, patterns_1.showAllPatterns)());
    }
});
// ── gen ──
program
    .command('gen <examples...>')
    .description('Generate regex from example strings')
    .action((examples) => {
    console.log((0, tester_1.generateRegex)(examples));
});
// ── bench ──
program
    .command('bench <pattern>')
    .description('Benchmark regex performance')
    .option('-i, --input <file>', 'Input file to benchmark against')
    .option('-t, --text <text>', 'Input text to benchmark against')
    .option('-n, --iterations <n>', 'Number of iterations', '10000')
    .action(async (pattern, opts) => {
    try {
        let text;
        if (opts.input) {
            if (!fs.existsSync(opts.input)) {
                console.error(chalk_1.default.red(`File not found: ${opts.input}`));
                process.exit(1);
            }
            text = fs.readFileSync(opts.input, 'utf-8');
        }
        else if (opts.text) {
            text = opts.text;
        }
        else if (!process.stdin.isTTY) {
            text = await readStdin();
        }
        else {
            // Default test string
            text = 'The quick brown fox jumps over 42 lazy dogs at 3.14 PM on 2026-03-20. Contact: admin@example.com or call +1-555-123-4567. Visit https://example.com/path?q=test&page=1 for details.';
            console.log(chalk_1.default.dim('No input provided, using default test string.\n'));
        }
        const iterations = parseInt(opts.iterations, 10) || 10000;
        console.log((0, tester_1.benchmarkRegex)(pattern, text, iterations));
    }
    catch (e) {
        console.error(chalk_1.default.red(`Error: ${e.message}`));
        process.exit(1);
    }
});
// ── repl ──
program
    .command('repl')
    .description('Start interactive REPL mode')
    .option('--flavor <flavor>', 'Regex flavor: js or python', 'js')
    .action((opts) => {
    (0, repl_1.startRepl)(opts.flavor);
});
// ── replace ──
program
    .command('replace <pattern> <replacement> [input]')
    .description('Replace matches in input with replacement string')
    .option('-f, --flags <flags>', 'Regex flags (e.g., "gi")', 'g')
    .action(async (pattern, replacement, input, opts) => {
    try {
        let text;
        if (input) {
            text = input;
        }
        else if (!process.stdin.isTTY) {
            text = await readStdin();
        }
        else {
            console.error(chalk_1.default.red('Error: No input provided.'));
            process.exit(1);
            return;
        }
        const re = new RegExp(pattern, opts.flags);
        const result = text.replace(re, replacement);
        console.log(chalk_1.default.bold.cyan('Regex Replace\n'));
        console.log(chalk_1.default.white('Pattern:     ') + chalk_1.default.yellow(`/${pattern}/${opts.flags}`));
        console.log(chalk_1.default.white('Replacement: ') + chalk_1.default.green(`"${replacement}"`));
        console.log(chalk_1.default.white('Before:      ') + chalk_1.default.dim(text));
        console.log(chalk_1.default.white('After:       ') + chalk_1.default.white(result));
    }
    catch (e) {
        console.error(chalk_1.default.red(`Error: ${e.message}`));
        process.exit(1);
    }
});
// ── validate ──
program
    .command('validate <pattern>')
    .description('Check if a regex pattern is valid')
    .option('-f, --flags <flags>', 'Regex flags', '')
    .action((pattern, opts) => {
    try {
        new RegExp(pattern, opts.flags);
        console.log(chalk_1.default.green.bold('VALID') + chalk_1.default.dim(` — /${pattern}/${opts.flags} is a valid regex`));
    }
    catch (e) {
        console.log(chalk_1.default.red.bold('INVALID') + chalk_1.default.dim(` — ${e.message}`));
        process.exit(1);
    }
});
// Handle no command — show help
program.action(() => {
    program.help();
});
function readStdin() {
    return new Promise((resolve, reject) => {
        let data = '';
        process.stdin.setEncoding('utf-8');
        process.stdin.on('data', (chunk) => { data += chunk; });
        process.stdin.on('end', () => resolve(data));
        process.stdin.on('error', reject);
    });
}
program.parse(process.argv);
//# sourceMappingURL=index.js.map