#!/usr/bin/env node
"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const commander_1 = require("commander");
const ora_1 = __importDefault(require("ora"));
const api_1 = require("./api");
const format_1 = require("./format");
const program = new commander_1.Command();
program
    .name('pkgsize')
    .description('Check npm package install and bundle sizes before adding dependencies')
    .version('1.0.0');
// Default command: check size of a package
program
    .argument('[package]', 'Package name to check (use "." for current project)')
    .option('--json', 'Output as JSON')
    .action(async (pkg, options) => {
    if (!pkg) {
        program.help();
        return;
    }
    if (pkg === '.') {
        // Analyze local project
        const spinner = (0, ora_1.default)('Analyzing local project...').start();
        try {
            const result = await (0, api_1.analyzeLocalProject)(process.cwd());
            spinner.stop();
            if (options.json) {
                console.log(JSON.stringify(result, null, 2));
            }
            else {
                (0, format_1.printLocalAnalysis)(result.name, result.totalSize, result.deps);
            }
        }
        catch (err) {
            spinner.fail(err.message);
            process.exit(1);
        }
        return;
    }
    const spinner = (0, ora_1.default)(`Fetching size data for ${pkg}...`).start();
    try {
        const size = await (0, api_1.getPackageSize)(pkg);
        spinner.stop();
        if (options.json) {
            console.log(JSON.stringify(size, null, 2));
        }
        else {
            (0, format_1.printPackageSize)(size);
        }
    }
    catch (err) {
        spinner.fail(err.message);
        process.exit(1);
    }
});
// Compare command
program
    .command('compare <packages...>')
    .description('Compare sizes of multiple packages side-by-side')
    .option('--json', 'Output as JSON')
    .action(async (packages, options) => {
    const spinner = (0, ora_1.default)(`Comparing ${packages.length} packages...`).start();
    try {
        const results = [];
        // Fetch in parallel
        const settled = await Promise.allSettled(packages.map((p) => (0, api_1.getPackageSize)(p)));
        for (let i = 0; i < settled.length; i++) {
            const r = settled[i];
            if (r.status === 'fulfilled') {
                results.push(r.value);
            }
            else {
                results.push({
                    name: packages[i],
                    version: 'error',
                    installSize: 0,
                    bundleSize: 0,
                    gzipSize: 0,
                    dependencyCount: 0,
                });
            }
        }
        spinner.stop();
        if (options.json) {
            console.log(JSON.stringify(results, null, 2));
        }
        else {
            (0, format_1.printCompareTable)(results);
        }
    }
    catch (err) {
        spinner.fail(err.message);
        process.exit(1);
    }
});
// Tree command
program
    .command('tree <package>')
    .description('Show which sub-dependencies are heaviest')
    .option('--json', 'Output as JSON')
    .action(async (pkg, options) => {
    const spinner = (0, ora_1.default)(`Building dependency tree for ${pkg}...`).start();
    try {
        const { depSizes } = await (0, api_1.getPackageTree)(pkg);
        spinner.stop();
        if (options.json) {
            console.log(JSON.stringify(depSizes, null, 2));
        }
        else {
            (0, format_1.printTree)(pkg, depSizes);
        }
    }
    catch (err) {
        spinner.fail(err.message);
        process.exit(1);
    }
});
// History command
program
    .command('history <package>')
    .description('Show package size over recent versions')
    .option('-n, --count <number>', 'Number of versions to show', '10')
    .option('--json', 'Output as JSON')
    .action(async (pkg, options) => {
    const count = parseInt(options.count || '10', 10);
    const spinner = (0, ora_1.default)(`Fetching size history for ${pkg}...`).start();
    try {
        const versions = await (0, api_1.getVersionHistory)(pkg, count);
        spinner.stop();
        if (options.json) {
            console.log(JSON.stringify(versions, null, 2));
        }
        else {
            (0, format_1.printHistory)(pkg, versions);
        }
    }
    catch (err) {
        spinner.fail(err.message);
        process.exit(1);
    }
});
// Budget command
program
    .command('budget <size>')
    .description('Check if current project fits within a size budget')
    .option('-a, --add <package>', 'Check if adding a package exceeds the budget')
    .option('--json', 'Output as JSON')
    .action(async (size, options) => {
    let budget;
    try {
        budget = (0, format_1.parseBytes)(size);
    }
    catch (err) {
        console.error(err.message);
        process.exit(1);
        return;
    }
    const spinner = (0, ora_1.default)('Calculating project size...').start();
    try {
        const project = await (0, api_1.analyzeLocalProject)(process.cwd());
        let addedPkg = null;
        if (options.add) {
            spinner.text = `Checking size of ${options.add}...`;
            addedPkg = await (0, api_1.getPackageSize)(options.add);
        }
        spinner.stop();
        if (options.json) {
            const result = {
                budget,
                currentSize: project.totalSize,
                package: addedPkg,
                newTotal: project.totalSize + (addedPkg?.gzipSize || 0),
                withinBudget: (project.totalSize + (addedPkg?.gzipSize || 0)) <= budget,
            };
            console.log(JSON.stringify(result, null, 2));
        }
        else {
            (0, format_1.printBudgetCheck)(budget, project.totalSize, addedPkg);
        }
    }
    catch (err) {
        spinner.fail(err.message);
        process.exit(1);
    }
});
// Alternatives command
program
    .command('alternatives <package>')
    .alias('alt')
    .description('Suggest lighter alternatives to a package')
    .option('--json', 'Output as JSON')
    .action(async (pkg, options) => {
    const staticAlts = (0, api_1.getAlternatives)(pkg);
    if (!staticAlts) {
        console.log('');
        console.log(`  No known alternatives for "${pkg}".`);
        console.log('  Try comparing manually: pkgsize compare pkg1 pkg2');
        console.log('');
        return;
    }
    const spinner = (0, ora_1.default)(`Finding alternatives for ${pkg}...`).start();
    try {
        const result = await (0, api_1.getAlternativesWithSizes)(pkg);
        spinner.stop();
        if (!result) {
            console.log('  Could not fetch size data.');
            return;
        }
        if (options.json) {
            console.log(JSON.stringify(result, null, 2));
        }
        else {
            (0, format_1.printAlternatives)(result.original, result.alternatives);
        }
    }
    catch (err) {
        spinner.fail(err.message);
        process.exit(1);
    }
});
program.parse();
//# sourceMappingURL=index.js.map