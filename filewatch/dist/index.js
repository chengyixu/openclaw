#!/usr/bin/env node
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const cli_1 = require("./cli");
const watcher_1 = require("./watcher");
const runner_1 = require("./runner");
const colors_1 = require("./colors");
async function main() {
    const options = (0, cli_1.parseArgs)(process.argv.slice(2));
    // Banner
    console.log('');
    (0, colors_1.log)(colors_1.colors.bold(colors_1.colors.cyan('filewatch')) + colors_1.colors.dim(' v1.0.0'));
    (0, colors_1.log)(colors_1.colors.dim(`Watching: ${options.patterns.join(', ')}`));
    (0, colors_1.log)(colors_1.colors.dim(`Command:  ${options.command} ${options.args.join(' ')}`));
    (0, colors_1.log)(colors_1.colors.dim(`Debounce: ${options.debounce}ms`));
    if (options.restart)
        (0, colors_1.log)(colors_1.colors.dim(`Mode:     restart (kills previous process)`));
    if (options.ignore.length > 0)
        (0, colors_1.log)(colors_1.colors.dim(`Ignoring: ${options.ignore.join(', ')}`));
    console.log('');
    let running = false;
    const runnerOptions = {
        command: options.command,
        args: options.args,
        restart: options.restart,
        clear: options.clear,
    };
    const executeCommand = async (changedFile) => {
        if (running && !options.restart)
            return;
        running = true;
        try {
            await (0, runner_1.runCommand)(runnerOptions, changedFile);
        }
        catch (err) {
            (0, colors_1.log)(colors_1.colors.red(`Error: ${err.message}`));
        }
        running = false;
    };
    // Initial run
    if (options.initial) {
        (0, colors_1.log)(colors_1.colors.magenta('Running initial command...'));
        await executeCommand(null);
    }
    // Start watching
    const cleanup = (0, watcher_1.startWatcher)({
        patterns: options.patterns,
        ignorePatterns: options.ignore,
        debounceMs: options.debounce,
        onChange: (filePath) => {
            executeCommand(filePath);
        },
    });
    (0, colors_1.log)(colors_1.colors.green('Watching for changes... Press Ctrl+C to stop.'));
    console.log('');
    // Graceful shutdown
    const shutdown = () => {
        console.log('');
        (0, colors_1.log)(colors_1.colors.yellow('Shutting down...'));
        cleanup();
        (0, runner_1.cleanupProcess)();
        process.exit(0);
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
}
main().catch((err) => {
    console.error(`Fatal error: ${err.message}`);
    process.exit(1);
});
//# sourceMappingURL=index.js.map