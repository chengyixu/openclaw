#!/usr/bin/env node
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const utils_1 = require("./utils");
const clean_1 = require("./commands/clean");
const size_1 = require("./commands/size");
const logs_1 = require("./commands/logs");
const inspect_1 = require("./commands/inspect");
const ports_1 = require("./commands/ports");
const stats_1 = require("./commands/stats");
const export_1 = require("./commands/export");
const run_1 = require("./commands/run");
const VERSION = '1.0.0';
function showHelp() {
    console.log();
    console.log((0, utils_1.color)(utils_1.c.bold + utils_1.c.cyan, '  dockerutil') + (0, utils_1.color)(utils_1.c.dim, ` v${VERSION}`));
    console.log((0, utils_1.color)(utils_1.c.dim, '  Docker helper utilities for developers'));
    console.log();
    console.log((0, utils_1.color)(utils_1.c.bold, '  COMMANDS'));
    console.log();
    console.log(`    ${(0, utils_1.color)(utils_1.c.green, 'clean')}                              Remove stopped containers, dangling images, unused volumes`);
    console.log(`    ${(0, utils_1.color)(utils_1.c.green, 'size')}                               Show Docker disk usage breakdown`);
    console.log(`    ${(0, utils_1.color)(utils_1.c.green, 'logs')} ${(0, utils_1.color)(utils_1.c.dim, '<container>')} ${(0, utils_1.color)(utils_1.c.dim, '[--tail N] [--follow]')}  Pretty log output with color-coded levels`);
    console.log(`    ${(0, utils_1.color)(utils_1.c.green, 'inspect')} ${(0, utils_1.color)(utils_1.c.dim, '<container>')}                    Formatted container info`);
    console.log(`    ${(0, utils_1.color)(utils_1.c.green, 'ports')}                              Show all port mappings across containers`);
    console.log(`    ${(0, utils_1.color)(utils_1.c.green, 'stats')}                              Live resource usage table`);
    console.log(`    ${(0, utils_1.color)(utils_1.c.green, 'export')} ${(0, utils_1.color)(utils_1.c.dim, '<container> <output.tar>')}        Export container filesystem to tar`);
    console.log(`    ${(0, utils_1.color)(utils_1.c.green, 'run')} ${(0, utils_1.color)(utils_1.c.dim, '<image> [command]')}                  One-off container command`);
    console.log();
    console.log((0, utils_1.color)(utils_1.c.bold, '  OPTIONS'));
    console.log();
    console.log(`    ${(0, utils_1.color)(utils_1.c.yellow, '--help, -h')}     Show this help`);
    console.log(`    ${(0, utils_1.color)(utils_1.c.yellow, '--version, -v')}  Show version`);
    console.log();
    console.log((0, utils_1.color)(utils_1.c.bold, '  EXAMPLES'));
    console.log();
    console.log((0, utils_1.color)(utils_1.c.dim, '    $ dockerutil clean'));
    console.log((0, utils_1.color)(utils_1.c.dim, '    $ dockerutil size'));
    console.log((0, utils_1.color)(utils_1.c.dim, '    $ dockerutil logs myapp --tail 50 --follow'));
    console.log((0, utils_1.color)(utils_1.c.dim, '    $ dockerutil inspect mycontainer'));
    console.log((0, utils_1.color)(utils_1.c.dim, '    $ dockerutil ports'));
    console.log((0, utils_1.color)(utils_1.c.dim, '    $ dockerutil stats'));
    console.log((0, utils_1.color)(utils_1.c.dim, '    $ dockerutil export mycontainer backup.tar'));
    console.log((0, utils_1.color)(utils_1.c.dim, '    $ dockerutil run node:18 "npm test"'));
    console.log();
}
function main() {
    const args = process.argv.slice(2);
    const command = args[0];
    const restArgs = args.slice(1);
    if (!command || command === '--help' || command === '-h') {
        showHelp();
        process.exit(0);
    }
    if (command === '--version' || command === '-v') {
        console.log(`dockerutil v${VERSION}`);
        process.exit(0);
    }
    switch (command) {
        case 'clean':
            (0, clean_1.clean)();
            break;
        case 'size':
            (0, size_1.size)();
            break;
        case 'logs':
            (0, logs_1.logs)(restArgs);
            break;
        case 'inspect':
            (0, inspect_1.inspect)(restArgs);
            break;
        case 'ports':
            (0, ports_1.ports)();
            break;
        case 'stats':
            (0, stats_1.stats)();
            break;
        case 'export':
            (0, export_1.exportContainer)(restArgs);
            break;
        case 'run':
            (0, run_1.run)(restArgs);
            break;
        default:
            console.error((0, utils_1.color)(utils_1.c.red, `  Unknown command: ${command}`));
            console.error((0, utils_1.color)(utils_1.c.dim, '  Run "dockerutil --help" for usage'));
            process.exit(1);
    }
}
main();
//# sourceMappingURL=index.js.map