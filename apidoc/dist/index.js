#!/usr/bin/env node
"use strict";
/**
 * apidoc-gen-cli — Generate API documentation from code comments.
 *
 * Usage:
 *   apidoc generate ./src/routes/ -o api-docs.md
 *   apidoc watch ./src/ -o docs/api.html -f html
 */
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
Object.defineProperty(exports, "__esModule", { value: true });
const commander_1 = require("commander");
const path = __importStar(require("path"));
const fs = __importStar(require("fs"));
const parser_1 = require("./parser");
const generator_1 = require("./generator");
const watcher_1 = require("./watcher");
const pkg = require('../package.json');
const program = new commander_1.Command();
program
    .name('apidoc')
    .description('Generate API documentation from JSDoc/TSDoc code comments')
    .version(pkg.version);
program
    .command('generate <source>')
    .alias('gen')
    .description('Scan source files and generate API documentation')
    .option('-o, --output <path>', 'Output file path', 'api-docs')
    .option('-f, --format <format>', 'Output format: markdown, html, json', 'markdown')
    .option('-t, --title <title>', 'API documentation title', 'API Documentation')
    .option('-v, --api-version <version>', 'API version', '1.0.0')
    .option('-b, --base-url <url>', 'Base URL for the API', '')
    .action(async (source, opts) => {
    const format = validateFormat(opts.format);
    const resolvedSource = path.resolve(source);
    if (!fs.existsSync(resolvedSource)) {
        console.error(`Error: Source path does not exist: ${resolvedSource}`);
        process.exit(1);
    }
    console.log(`\n  Scanning ${resolvedSource}...\n`);
    try {
        const endpoints = await (0, parser_1.scanDirectory)(resolvedSource);
        if (endpoints.length === 0) {
            console.log('  No API endpoints found. Make sure your code has @route tags in JSDoc comments.');
            console.log('  Example:');
            console.log('    /**');
            console.log('     * Get all users');
            console.log('     * @route GET /api/users');
            console.log('     * @response 200 {User[]} - List of users');
            console.log('     */');
            process.exit(0);
        }
        const doc = (0, parser_1.buildApiDoc)(endpoints, {
            title: opts.title,
            version: opts.apiVersion,
            description: '',
            baseUrl: opts.baseUrl,
        });
        const output = (0, generator_1.generate)(doc, format);
        const ext = (0, generator_1.getExtension)(format);
        const outPath = opts.output.endsWith(ext)
            ? path.resolve(opts.output)
            : path.resolve(opts.output + ext);
        const outDir = path.dirname(outPath);
        if (!fs.existsSync(outDir)) {
            fs.mkdirSync(outDir, { recursive: true });
        }
        fs.writeFileSync(outPath, output, 'utf-8');
        console.log(`  Found ${endpoints.length} endpoint(s)`);
        console.log(`  Output: ${outPath}`);
        console.log(`  Format: ${format}\n`);
    }
    catch (err) {
        console.error(`Error: ${err.message}`);
        process.exit(1);
    }
});
program
    .command('watch <source>')
    .description('Watch source files and regenerate docs on changes')
    .option('-o, --output <path>', 'Output file path', 'api-docs')
    .option('-f, --format <format>', 'Output format: markdown, html, json', 'markdown')
    .option('-t, --title <title>', 'API documentation title', 'API Documentation')
    .option('-v, --api-version <version>', 'API version', '1.0.0')
    .option('-b, --base-url <url>', 'Base URL for the API', '')
    .action((source, opts) => {
    const format = validateFormat(opts.format);
    const resolvedSource = path.resolve(source);
    if (!fs.existsSync(resolvedSource)) {
        console.error(`Error: Source path does not exist: ${resolvedSource}`);
        process.exit(1);
    }
    (0, watcher_1.startWatcher)({
        source: resolvedSource,
        output: path.resolve(opts.output + (0, generator_1.getExtension)(format)),
        format,
        title: opts.title,
        version: opts.apiVersion,
        baseUrl: opts.baseUrl,
    });
});
function validateFormat(format) {
    const valid = ['markdown', 'html', 'json'];
    if (!valid.includes(format)) {
        console.error(`Error: Invalid format "${format}". Must be one of: ${valid.join(', ')}`);
        process.exit(1);
    }
    return format;
}
program.parse(process.argv);
// Show help if no command specified
if (!process.argv.slice(2).length) {
    program.outputHelp();
}
//# sourceMappingURL=index.js.map