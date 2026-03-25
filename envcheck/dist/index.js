#!/usr/bin/env node
"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const commander_1 = require("commander");
const parser_1 = require("./parser");
const checker_1 = require("./checker");
const formatter_1 = require("./formatter");
const chalk_1 = __importDefault(require("chalk"));
const pkg = require('../package.json');
const program = new commander_1.Command();
program
    .name('envcheck')
    .description('Validate .env files against .env.example — find missing, extra, and empty variables')
    .version(pkg.version)
    .option('-e, --env <path>', 'path to .env file', '.env')
    .option('-t, --template <path>', 'path to template file (e.g. .env.example)', '.env.example')
    .option('-s, --strict', 'exit with code 1 if any variables are missing (for CI/CD)', false)
    .option('-f, --format <format>', 'output format: text or json', 'text')
    .option('--strict-empty', 'also fail on empty variables in strict mode', false)
    .option('--strict-extra', 'also fail on extra variables in strict mode', false)
    .action((options) => {
    const envPath = options.env;
    const templatePath = options.template;
    const strict = options.strict;
    const strictEmpty = options.strictEmpty;
    const strictExtra = options.strictExtra;
    const format = options.format;
    if (format !== 'text' && format !== 'json') {
        console.error(chalk_1.default.red(`Invalid format "${format}". Use "text" or "json".`));
        process.exit(2);
    }
    // Parse both files
    const env = (0, parser_1.parseEnvFile)(envPath);
    const template = (0, parser_1.parseEnvFile)(templatePath);
    // Check if files exist
    if (!template.exists) {
        if (format === 'json') {
            console.log(JSON.stringify({ error: `Template file not found: ${templatePath}` }, null, 2));
        }
        else {
            console.error(chalk_1.default.red(`\n  Template file not found: ${templatePath}`));
            console.error(chalk_1.default.gray('  Create a .env.example or specify a template with --template\n'));
        }
        process.exit(2);
    }
    if (!env.exists) {
        if (format === 'json') {
            console.log(JSON.stringify({ error: `Env file not found: ${envPath}` }, null, 2));
        }
        else {
            console.error(chalk_1.default.red(`\n  Env file not found: ${envPath}`));
            console.error(chalk_1.default.gray('  Create a .env file or specify one with --env\n'));
        }
        process.exit(2);
    }
    // Run the check
    const result = (0, checker_1.checkEnv)(env, template);
    // Output
    console.log((0, formatter_1.formatResult)(result, format));
    // Exit code logic for strict mode
    if (strict) {
        let shouldFail = false;
        if (result.missing.length > 0) {
            shouldFail = true;
        }
        if (strictEmpty && result.empty.length > 0) {
            shouldFail = true;
        }
        if (strictExtra && result.extra.length > 0) {
            shouldFail = true;
        }
        if (shouldFail) {
            process.exit(1);
        }
    }
});
program.parse();
//# sourceMappingURL=index.js.map