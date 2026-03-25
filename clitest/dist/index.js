#!/usr/bin/env node
"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const commander_1 = require("commander");
const chalk_1 = __importDefault(require("chalk"));
const runner_1 = require("./runner");
const init_1 = require("./init");
const snapshot_1 = require("./snapshot");
const pkg = require('../package.json');
const program = new commander_1.Command();
program
    .name('clitest')
    .description('A testing framework for CLI tools. Define tests in YAML, run with snapshots, parallel execution, and TAP output.')
    .version(pkg.version);
// Run command
program
    .command('run <file>')
    .description('Run tests defined in a YAML file')
    .option('-n, --name <name>', 'Run only the test with this name')
    .option('-p, --parallel', 'Run tests in parallel', false)
    .option('-t, --tap', 'Output results in TAP format', false)
    .option('-v, --verbose', 'Show stdout/stderr for failed tests', false)
    .option('--timeout <ms>', 'Default timeout per test in ms', '30000')
    .option('--bail', 'Stop on first failure', false)
    .action(async (file, opts) => {
    try {
        const { exitCode } = await (0, runner_1.runTests)(file, {
            filter: opts.name,
            parallel: opts.parallel,
            tap: opts.tap,
            verbose: opts.verbose,
            timeout: parseInt(opts.timeout, 10),
            bail: opts.bail,
        });
        process.exit(exitCode);
    }
    catch (err) {
        console.error(chalk_1.default.red(`Error: ${err.message}`));
        process.exit(2);
    }
});
// Init command
program
    .command('init <tool>')
    .description('Generate a test YAML file by auto-discovering flags from a CLI tool')
    .option('-o, --output <file>', 'Output file path')
    .action((tool, opts) => {
    try {
        const outFile = (0, init_1.initTests)(tool, opts.output);
        console.log(chalk_1.default.green(`Test file generated: ${outFile}`));
        console.log(chalk_1.default.gray(`Run with: clitest run ${outFile}`));
    }
    catch (err) {
        console.error(chalk_1.default.red(`Error: ${err.message}`));
        process.exit(2);
    }
});
// Snapshot command
program
    .command('snapshot <command...>')
    .description('Take or compare a snapshot of a command\'s output')
    .option('-u, --update', 'Update existing snapshot', false)
    .action((commandParts, opts) => {
    const command = commandParts.join(' ');
    const result = (0, snapshot_1.snapshotCommand)(command, opts.update);
    console.log(result.message);
    if (!result.passed) {
        process.exit(1);
    }
});
// Snapshot list
program
    .command('snapshot-list')
    .description('List all saved snapshots')
    .action(() => {
    const commands = (0, snapshot_1.listSnapshots)();
    if (commands.length === 0) {
        console.log(chalk_1.default.gray('No snapshots found.'));
    }
    else {
        console.log(chalk_1.default.bold('Saved snapshots:'));
        for (const cmd of commands) {
            console.log(`  ${cmd}`);
        }
    }
});
// Snapshot clear
program
    .command('snapshot-clear')
    .description('Clear all saved snapshots')
    .action(() => {
    (0, snapshot_1.clearSnapshots)();
    console.log(chalk_1.default.green('All snapshots cleared.'));
});
program.parse();
//# sourceMappingURL=index.js.map