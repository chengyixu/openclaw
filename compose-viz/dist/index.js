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
const fs = __importStar(require("fs"));
const chalk_1 = __importDefault(require("chalk"));
const parser_1 = require("./parser");
const visualizer_1 = require("./visualizer");
const differ_1 = require("./differ");
const mermaid_1 = require("./mermaid");
const VERSION = '1.0.0';
function printHelp() {
    console.log(`
${chalk_1.default.bold.cyan('compose-viz')} v${VERSION} ${chalk_1.default.gray('- Visualize Docker Compose files in the terminal')}

${chalk_1.default.bold('USAGE:')}
  compose-viz <file>                     ${chalk_1.default.gray('Visualize a compose file')}
  compose-viz diff <file1> <file2>       ${chalk_1.default.gray('Compare two compose files')}
  compose-viz --mermaid <file>           ${chalk_1.default.gray('Export Mermaid diagram')}
  compose-viz --validate <file>          ${chalk_1.default.gray('Validate compose file structure')}
  compose-viz --env-check <file>         ${chalk_1.default.gray('Check for missing env variables')}

${chalk_1.default.bold('OPTIONS:')}
  -h, --help                             ${chalk_1.default.gray('Show this help message')}
  -v, --version                          ${chalk_1.default.gray('Show version number')}
  --mermaid                              ${chalk_1.default.gray('Export as Mermaid diagram syntax')}
  --validate                             ${chalk_1.default.gray('Only run validation checks')}
  --env-check                            ${chalk_1.default.gray('Only check for missing env variables')}
  --no-color                             ${chalk_1.default.gray('Disable colored output')}
  --tree                                 ${chalk_1.default.gray('Show only the dependency tree')}
  --services                             ${chalk_1.default.gray('Show only the services table')}

${chalk_1.default.bold('SUPPORTED FILES:')}
  docker-compose.yml, docker-compose.yaml, compose.yml, compose.yaml

${chalk_1.default.bold('EXAMPLES:')}
  ${chalk_1.default.gray('$')} compose-viz docker-compose.yml
  ${chalk_1.default.gray('$')} compose-viz diff staging.yml production.yml
  ${chalk_1.default.gray('$')} compose-viz --mermaid docker-compose.yml > diagram.mmd
  ${chalk_1.default.gray('$')} compose-viz --validate compose.yaml
`);
}
function findComposeFile() {
    const candidates = [
        'docker-compose.yml',
        'docker-compose.yaml',
        'compose.yml',
        'compose.yaml',
    ];
    for (const candidate of candidates) {
        if (fs.existsSync(candidate)) {
            return candidate;
        }
    }
    return null;
}
function main() {
    const args = process.argv.slice(2);
    if (args.length === 0) {
        // Try to auto-detect compose file
        const detected = findComposeFile();
        if (detected) {
            runVisualize(detected);
        }
        else {
            printHelp();
        }
        return;
    }
    // Parse flags
    const flags = new Set();
    const positional = [];
    for (const arg of args) {
        if (arg.startsWith('-')) {
            flags.add(arg);
        }
        else {
            positional.push(arg);
        }
    }
    if (flags.has('-h') || flags.has('--help')) {
        printHelp();
        return;
    }
    if (flags.has('-v') || flags.has('--version')) {
        console.log(`compose-viz v${VERSION}`);
        return;
    }
    if (flags.has('--no-color')) {
        chalk_1.default.level = 0;
    }
    // Diff mode
    if (positional[0] === 'diff') {
        if (positional.length < 3) {
            console.error(chalk_1.default.red('Error: diff requires two files'));
            console.error(chalk_1.default.gray('Usage: compose-viz diff <file1> <file2>'));
            process.exit(1);
        }
        runDiff(positional[1], positional[2]);
        return;
    }
    // Determine file
    const file = positional[0] || findComposeFile();
    if (!file) {
        console.error(chalk_1.default.red('Error: No compose file specified and none auto-detected'));
        console.error(chalk_1.default.gray('Usage: compose-viz <docker-compose.yml>'));
        process.exit(1);
    }
    if (!fs.existsSync(file)) {
        console.error(chalk_1.default.red(`Error: File not found: ${file}`));
        process.exit(1);
    }
    // Mermaid export
    if (flags.has('--mermaid')) {
        runMermaid(file);
        return;
    }
    // Validate only
    if (flags.has('--validate')) {
        runValidate(file);
        return;
    }
    // Env check only
    if (flags.has('--env-check')) {
        runEnvCheck(file);
        return;
    }
    // Tree only
    if (flags.has('--tree')) {
        try {
            const compose = (0, parser_1.parseComposeFile)(file);
            console.log((0, visualizer_1.renderDependencyTree)(compose));
        }
        catch (err) {
            console.error(chalk_1.default.red(`Error: ${err.message}`));
            process.exit(1);
        }
        return;
    }
    // Services only
    if (flags.has('--services')) {
        try {
            const compose = (0, parser_1.parseComposeFile)(file);
            console.log((0, visualizer_1.renderServicesTable)(compose));
        }
        catch (err) {
            console.error(chalk_1.default.red(`Error: ${err.message}`));
            process.exit(1);
        }
        return;
    }
    // Full visualization
    runVisualize(file);
}
function runVisualize(file) {
    try {
        const compose = (0, parser_1.parseComposeFile)(file);
        const issues = (0, parser_1.validateCompose)(compose);
        const missing = (0, parser_1.detectMissingEnvVars)(compose);
        console.log((0, visualizer_1.renderFullVisualization)(compose, issues, missing));
    }
    catch (err) {
        console.error(chalk_1.default.red(`Error parsing compose file: ${err.message}`));
        process.exit(1);
    }
}
function runDiff(fileA, fileB) {
    try {
        if (!fs.existsSync(fileA)) {
            console.error(chalk_1.default.red(`Error: File not found: ${fileA}`));
            process.exit(1);
        }
        if (!fs.existsSync(fileB)) {
            console.error(chalk_1.default.red(`Error: File not found: ${fileB}`));
            process.exit(1);
        }
        const composeA = (0, parser_1.parseComposeFile)(fileA);
        const composeB = (0, parser_1.parseComposeFile)(fileB);
        console.log((0, differ_1.diffComposeFiles)(composeA, composeB));
    }
    catch (err) {
        console.error(chalk_1.default.red(`Error: ${err.message}`));
        process.exit(1);
    }
}
function runMermaid(file) {
    try {
        const compose = (0, parser_1.parseComposeFile)(file);
        console.log((0, mermaid_1.generateMermaid)(compose));
    }
    catch (err) {
        console.error(chalk_1.default.red(`Error: ${err.message}`));
        process.exit(1);
    }
}
function runValidate(file) {
    try {
        const compose = (0, parser_1.parseComposeFile)(file);
        const issues = (0, parser_1.validateCompose)(compose);
        console.log((0, visualizer_1.renderValidation)(issues));
        if (issues.some(i => i.level === 'error')) {
            process.exit(1);
        }
    }
    catch (err) {
        console.error(chalk_1.default.red(`Error: ${err.message}`));
        process.exit(1);
    }
}
function runEnvCheck(file) {
    try {
        const compose = (0, parser_1.parseComposeFile)(file);
        const missing = (0, parser_1.detectMissingEnvVars)(compose);
        console.log((0, visualizer_1.renderMissingEnvVars)(missing));
        if (missing.length > 0) {
            process.exit(1);
        }
    }
    catch (err) {
        console.error(chalk_1.default.red(`Error: ${err.message}`));
        process.exit(1);
    }
}
main();
//# sourceMappingURL=index.js.map