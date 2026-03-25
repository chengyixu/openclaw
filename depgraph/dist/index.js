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
const resolver_1 = require("./resolver");
const tree_1 = require("./tree");
const analyzer_1 = require("./analyzer");
const pkg = require('../package.json');
const program = new commander_1.Command();
program
    .name('depgraph')
    .version(pkg.version)
    .description('Visualize npm package dependency trees in the terminal')
    .argument('[package]', 'package name to analyze (reads local package.json if omitted)')
    .option('-d, --depth <n>', 'maximum depth to traverse', '3')
    .option('--outdated', 'highlight outdated dependencies in red')
    .option('--sizes', 'show bundle sizes for each dependency')
    .option('--duplicates', 'find duplicate dependencies')
    .option('--circular', 'detect circular dependencies')
    .option('--licenses', 'show license for each dependency')
    .option('--json', 'export output as JSON')
    .option('--dev', 'include devDependencies')
    .option('--no-color', 'disable colored output')
    .action(async (packageName, options) => {
    try {
        const maxDepth = parseInt(options.depth, 10) || 3;
        const useColor = options.color !== false;
        const log = options.json ? (...args) => process.stderr.write(args.join(' ') + '\n') : console.log;
        log(useColor ? chalk_1.default.bold.blue('\n  depgraph') + chalk_1.default.gray(` v${pkg.version}`) : `\n  depgraph v${pkg.version}`);
        log(useColor ? chalk_1.default.gray('  Resolving dependency tree...\n') : '  Resolving dependency tree...\n');
        const resolveOpts = {
            maxDepth,
            includeDev: !!options.dev,
            showSizes: !!options.sizes,
            showLicenses: !!options.licenses,
        };
        let tree;
        if (packageName) {
            tree = await (0, resolver_1.resolveTree)(packageName, undefined, resolveOpts);
        }
        else {
            tree = await (0, resolver_1.resolveFromPackageJson)(undefined, resolveOpts);
        }
        // Outdated check
        let outdatedMap = new Map();
        if (options.outdated) {
            log(useColor ? chalk_1.default.gray('  Checking for outdated packages...') : '  Checking for outdated packages...');
            outdatedMap = await (0, analyzer_1.findOutdated)(tree);
        }
        // JSON output
        if (options.json) {
            const jsonData = (0, tree_1.treeToJson)(tree);
            console.log(JSON.stringify(jsonData, null, 2));
            return;
        }
        // Render tree
        const output = (0, tree_1.renderTree)(tree, {
            showSizes: !!options.sizes,
            showLicenses: !!options.licenses,
            showOutdated: !!options.outdated,
            outdatedMap,
            useColor,
        });
        console.log(output);
        // Stats
        console.log((0, analyzer_1.formatStats)(tree, useColor));
        // Circular deps
        if (options.circular) {
            const circulars = (0, analyzer_1.findCircularDeps)(tree);
            console.log((0, analyzer_1.formatCircularReport)(circulars, useColor));
        }
        // Duplicates
        if (options.duplicates) {
            const dupes = (0, analyzer_1.findDuplicates)(tree);
            console.log((0, analyzer_1.formatDuplicateReport)(dupes, useColor));
        }
        // Licenses
        if (options.licenses) {
            const licSummary = (0, analyzer_1.summarizeLicenses)(tree);
            console.log((0, analyzer_1.formatLicenseReport)(licSummary, useColor));
        }
        console.log('');
    }
    catch (err) {
        console.error(chalk_1.default.red(`\n  Error: ${err.message}\n`));
        process.exit(1);
    }
});
// Diff subcommand
program
    .command('diff <file1> <file2>')
    .description('Compare dependencies between two package.json files')
    .option('--json', 'output as JSON')
    .option('--no-color', 'disable colored output')
    .action(async (file1, file2, options) => {
    try {
        const useColor = options.color !== false;
        const pkg1 = (0, resolver_1.readLocalPackageJson)(path.resolve(file1));
        const pkg2 = (0, resolver_1.readLocalPackageJson)(path.resolve(file2));
        if (!pkg1) {
            console.error(chalk_1.default.red(`Could not read ${file1}`));
            process.exit(1);
        }
        if (!pkg2) {
            console.error(chalk_1.default.red(`Could not read ${file2}`));
            process.exit(1);
        }
        console.log(useColor ? chalk_1.default.bold.blue('\n  depgraph diff\n') : '\n  depgraph diff\n');
        console.log(useColor ? `  ${chalk_1.default.gray('Comparing:')}` : '  Comparing:');
        console.log(useColor ? `  ${chalk_1.default.cyan(file1)}` : `  ${file1}`);
        console.log(useColor ? `  ${chalk_1.default.cyan(file2)}` : `  ${file2}`);
        const deps1 = { ...(pkg1.dependencies || {}), ...(pkg1.devDependencies || {}) };
        const deps2 = { ...(pkg2.dependencies || {}), ...(pkg2.devDependencies || {}) };
        const diff = (0, analyzer_1.diffPackageJsons)(deps1, deps2);
        if (options.json) {
            console.log(JSON.stringify(diff, null, 2));
            return;
        }
        console.log((0, analyzer_1.formatDiffReport)(diff, useColor));
        console.log('');
    }
    catch (err) {
        console.error(chalk_1.default.red(`\n  Error: ${err.message}\n`));
        process.exit(1);
    }
});
program.parse();
//# sourceMappingURL=index.js.map