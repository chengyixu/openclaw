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
const path = __importStar(require("path"));
const fs = __importStar(require("fs"));
const scanner_1 = require("./scanner");
const generator_1 = require("./generator");
const validator_1 = require("./validator");
const differ_1 = require("./differ");
const program = new commander_1.Command();
program
    .name('apispec')
    .version('1.0.0')
    .description('Generate OpenAPI specs from Express/Fastify/Koa route files');
// ─── SCAN ──────────────────────────────────────────────────────────────────────
program
    .command('scan <dir>')
    .description('Scan route files and generate an OpenAPI spec')
    .option('-o, --output <path>', 'Output file path (default: stdout)')
    .option('-f, --format <format>', 'Output format: yaml or json', 'yaml')
    .option('-t, --title <title>', 'API title', 'API Documentation')
    .option('-v, --api-version <version>', 'API version', '1.0.0')
    .option('-d, --description <desc>', 'API description')
    .option('-s, --server <url>', 'Server URL', 'http://localhost:3000')
    .option('--verbose', 'Show detailed output', false)
    .action(async (dir, opts) => {
    try {
        const resolvedDir = path.resolve(dir);
        console.log(chalk_1.default.cyan(`Scanning routes in: ${resolvedDir}`));
        const { routes, framework } = await (0, scanner_1.scanDirectory)(resolvedDir);
        if (routes.length === 0) {
            console.log(chalk_1.default.yellow('No routes found. Make sure the directory contains Express, Fastify, or Koa route files.'));
            process.exit(0);
        }
        console.log(chalk_1.default.green(`Found ${routes.length} route(s) [${framework}]`));
        if (opts.verbose) {
            console.log('');
            for (const route of routes) {
                const methodColor = getMethodColor(route.method);
                console.log(`  ${methodColor(route.method.padEnd(7))} ${route.path}` +
                    (route.middleware.length > 0 ? chalk_1.default.gray(` [${route.middleware.join(', ')}]`) : '') +
                    chalk_1.default.gray(` -> ${route.handler}`) +
                    chalk_1.default.dim(` (${path.relative(resolvedDir, route.file)}:${route.line})`));
            }
            console.log('');
        }
        const specOptions = {
            title: opts.title,
            version: opts.apiVersion,
            description: opts.description || `Auto-generated API spec from ${path.basename(resolvedDir)}`,
            serverUrl: opts.server,
            format: opts.format,
        };
        const spec = (0, generator_1.generateSpec)(routes, specOptions);
        if (opts.output) {
            const outputPath = path.resolve(opts.output);
            (0, generator_1.writeSpec)(spec, outputPath, opts.format);
            console.log(chalk_1.default.green(`Spec written to: ${outputPath}`));
        }
        else {
            console.log('');
            console.log((0, generator_1.specToString)(spec, opts.format));
        }
    }
    catch (err) {
        console.error(chalk_1.default.red(`Error: ${err.message}`));
        process.exit(1);
    }
});
// ─── VALIDATE ──────────────────────────────────────────────────────────────────
program
    .command('validate <spec>')
    .description('Validate an OpenAPI spec file')
    .option('--strict', 'Treat warnings as errors', false)
    .action((specPath, opts) => {
    try {
        const resolvedPath = path.resolve(specPath);
        if (!fs.existsSync(resolvedPath)) {
            console.error(chalk_1.default.red(`File not found: ${resolvedPath}`));
            process.exit(1);
        }
        console.log(chalk_1.default.cyan(`Validating: ${resolvedPath}`));
        console.log('');
        const result = (0, validator_1.validateSpec)(resolvedPath);
        // Errors
        if (result.errors.length > 0) {
            console.log(chalk_1.default.red.bold(`  ERRORS (${result.errors.length}):`));
            for (const err of result.errors) {
                console.log(chalk_1.default.red(`    ${err.path}: ${err.message}`));
            }
            console.log('');
        }
        // Warnings
        if (result.warnings.length > 0) {
            console.log(chalk_1.default.yellow.bold(`  WARNINGS (${result.warnings.length}):`));
            for (const warn of result.warnings) {
                console.log(chalk_1.default.yellow(`    ${warn.path}: ${warn.message}`));
            }
            console.log('');
        }
        // Info
        if (result.info.length > 0) {
            console.log(chalk_1.default.blue.bold(`  SUGGESTIONS (${result.info.length}):`));
            for (const info of result.info) {
                console.log(chalk_1.default.blue(`    ${info.path}: ${info.message}`));
            }
            console.log('');
        }
        // Summary
        const icon = result.valid ? chalk_1.default.green('VALID') : chalk_1.default.red('INVALID');
        console.log(`  ${icon} ${result.summary}`);
        const exitCode = result.valid ? 0 : 1;
        const strictFail = opts.strict && result.warnings.length > 0;
        process.exit(strictFail ? 1 : exitCode);
    }
    catch (err) {
        console.error(chalk_1.default.red(`Error: ${err.message}`));
        process.exit(1);
    }
});
// ─── DIFF ──────────────────────────────────────────────────────────────────────
program
    .command('diff <old> <new>')
    .description('Diff two OpenAPI spec files')
    .option('--breaking-only', 'Show only breaking changes', false)
    .action((oldPath, newPath, opts) => {
    try {
        const resolvedOld = path.resolve(oldPath);
        const resolvedNew = path.resolve(newPath);
        if (!fs.existsSync(resolvedOld)) {
            console.error(chalk_1.default.red(`File not found: ${resolvedOld}`));
            process.exit(1);
        }
        if (!fs.existsSync(resolvedNew)) {
            console.error(chalk_1.default.red(`File not found: ${resolvedNew}`));
            process.exit(1);
        }
        console.log(chalk_1.default.cyan(`Comparing:`));
        console.log(chalk_1.default.dim(`  Old: ${resolvedOld}`));
        console.log(chalk_1.default.dim(`  New: ${resolvedNew}`));
        console.log('');
        const result = (0, differ_1.diffSpecs)(resolvedOld, resolvedNew);
        if (result.entries.length === 0) {
            console.log(chalk_1.default.green('  No differences found.'));
            process.exit(0);
        }
        const entries = opts.breakingOnly ? result.breakingChanges : result.entries;
        // Group by type
        const added = entries.filter(e => e.type === 'added');
        const removed = entries.filter(e => e.type === 'removed');
        const changed = entries.filter(e => e.type === 'changed');
        if (added.length > 0) {
            console.log(chalk_1.default.green.bold('  ADDED:'));
            for (const entry of added) {
                const brk = entry.breaking ? chalk_1.default.red(' [BREAKING]') : '';
                console.log(chalk_1.default.green(`    + ${entry.description}${brk}`));
            }
            console.log('');
        }
        if (removed.length > 0) {
            console.log(chalk_1.default.red.bold('  REMOVED:'));
            for (const entry of removed) {
                const brk = entry.breaking ? chalk_1.default.red(' [BREAKING]') : '';
                console.log(chalk_1.default.red(`    - ${entry.description}${brk}`));
            }
            console.log('');
        }
        if (changed.length > 0) {
            console.log(chalk_1.default.yellow.bold('  CHANGED:'));
            for (const entry of changed) {
                const brk = entry.breaking ? chalk_1.default.red(' [BREAKING]') : '';
                console.log(chalk_1.default.yellow(`    ~ ${entry.description}${brk}`));
            }
            console.log('');
        }
        console.log(`  ${result.summary}`);
        if (result.breakingChanges.length > 0) {
            console.log(chalk_1.default.red.bold(`\n  ${result.breakingChanges.length} BREAKING CHANGE(S) DETECTED`));
            process.exit(1);
        }
    }
    catch (err) {
        console.error(chalk_1.default.red(`Error: ${err.message}`));
        process.exit(1);
    }
});
// ─── SERVE ─────────────────────────────────────────────────────────────────────
program
    .command('serve <spec>')
    .description('Serve Swagger UI for an OpenAPI spec')
    .option('-p, --port <port>', 'Port number', '8080')
    .action(async (specPath, opts) => {
    try {
        const resolvedPath = path.resolve(specPath);
        if (!fs.existsSync(resolvedPath)) {
            console.error(chalk_1.default.red(`File not found: ${resolvedPath}`));
            process.exit(1);
        }
        const port = parseInt(opts.port, 10);
        const express = require('express');
        const swaggerUi = require('swagger-ui-express');
        const yaml = require('js-yaml');
        const content = fs.readFileSync(resolvedPath, 'utf-8');
        const spec = resolvedPath.endsWith('.json')
            ? JSON.parse(content)
            : yaml.load(content);
        const app = express();
        app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(spec, {
            customCss: '.swagger-ui .topbar { display: none }',
            customSiteTitle: spec.info?.title || 'API Documentation',
        }));
        // Serve raw spec
        app.get('/spec.json', (_req, res) => res.json(spec));
        app.get('/spec.yaml', (_req, res) => {
            res.type('text/yaml').send(yaml.dump(spec));
        });
        // Redirect root to docs
        app.get('/', (_req, res) => res.redirect('/api-docs'));
        const server = app.listen(port, () => {
            const url = `http://localhost:${port}/api-docs`;
            console.log(chalk_1.default.green(`Swagger UI running at: ${url}`));
            console.log(chalk_1.default.dim(`  Raw spec: http://localhost:${port}/spec.json`));
            console.log(chalk_1.default.dim(`  Press Ctrl+C to stop`));
            // Try to open browser
            try {
                const open = require('open');
                open(url).catch(() => { });
            }
            catch {
                // open is optional
            }
        });
        // Graceful shutdown
        process.on('SIGINT', () => {
            console.log(chalk_1.default.dim('\nShutting down...'));
            server.close();
            process.exit(0);
        });
    }
    catch (err) {
        console.error(chalk_1.default.red(`Error: ${err.message}`));
        process.exit(1);
    }
});
// ─── GENERATE ──────────────────────────────────────────────────────────────────
program
    .command('generate <spec>')
    .description('Generate route stubs from an OpenAPI spec')
    .option('-f, --framework <framework>', 'Target framework: express, fastify, koa', 'express')
    .option('-o, --output <path>', 'Output file path (default: stdout)')
    .action((specPath, opts) => {
    try {
        const resolvedPath = path.resolve(specPath);
        if (!fs.existsSync(resolvedPath)) {
            console.error(chalk_1.default.red(`File not found: ${resolvedPath}`));
            process.exit(1);
        }
        const content = fs.readFileSync(resolvedPath, 'utf-8');
        const yaml = require('js-yaml');
        const spec = resolvedPath.endsWith('.json')
            ? JSON.parse(content)
            : yaml.load(content);
        const validFrameworks = ['express', 'fastify', 'koa'];
        if (!validFrameworks.includes(opts.framework)) {
            console.error(chalk_1.default.red(`Invalid framework "${opts.framework}". Use: ${validFrameworks.join(', ')}`));
            process.exit(1);
        }
        const stubs = (0, generator_1.generateRouteStubs)(spec, opts.framework);
        if (opts.output) {
            const outputPath = path.resolve(opts.output);
            fs.writeFileSync(outputPath, stubs, 'utf-8');
            console.log(chalk_1.default.green(`Route stubs written to: ${outputPath}`));
        }
        else {
            console.log(stubs);
        }
    }
    catch (err) {
        console.error(chalk_1.default.red(`Error: ${err.message}`));
        process.exit(1);
    }
});
// ─── HELPERS ───────────────────────────────────────────────────────────────────
function getMethodColor(method) {
    switch (method.toUpperCase()) {
        case 'GET': return chalk_1.default.green;
        case 'POST': return chalk_1.default.blue;
        case 'PUT': return chalk_1.default.yellow;
        case 'PATCH': return chalk_1.default.magenta;
        case 'DELETE': return chalk_1.default.red;
        case 'OPTIONS': return chalk_1.default.cyan;
        case 'HEAD': return chalk_1.default.gray;
        default: return chalk_1.default.white;
    }
}
// ─── RUN ───────────────────────────────────────────────────────────────────────
program.parse(process.argv);
if (!process.argv.slice(2).length) {
    program.outputHelp();
}
//# sourceMappingURL=index.js.map