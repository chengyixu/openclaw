#!/usr/bin/env node
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const commander_1 = require("commander");
const add_1 = require("./commands/add");
const check_1 = require("./commands/check");
const list_1 = require("./commands/list");
const remove_1 = require("./commands/remove");
const watch_1 = require("./commands/watch");
const history_1 = require("./commands/history");
const program = new commander_1.Command();
program
    .name('pricemon')
    .description('Monitor prices on any website and get alerts on changes')
    .version('1.0.0');
program
    .command('add <url>')
    .description('Add a URL to track')
    .requiredOption('-s, --selector <selector>', 'CSS selector for the price element')
    .option('-n, --name <name>', 'Friendly name for this item')
    .option('--cdp', 'Force using Chrome CDP for this item', false)
    .action(async (url, options) => {
    try {
        await (0, add_1.addCommand)(url, options);
    }
    catch (err) {
        console.error(`Error: ${err.message}`);
        process.exit(1);
    }
});
program
    .command('check')
    .description('Check prices for all tracked items')
    .action(async () => {
    try {
        await (0, check_1.checkCommand)();
    }
    catch (err) {
        console.error(`Error: ${err.message}`);
        process.exit(1);
    }
});
program
    .command('list')
    .alias('ls')
    .description('List all tracked items')
    .action(() => {
    (0, list_1.listCommand)();
});
program
    .command('remove <id>')
    .alias('rm')
    .description('Remove a tracked item by ID or name')
    .action((id) => {
    (0, remove_1.removeCommand)(id);
});
program
    .command('watch')
    .description('Continuously monitor prices with notifications')
    .option('-i, --interval <minutes>', 'Check interval in minutes', '5')
    .action(async (options) => {
    try {
        await (0, watch_1.watchCommand)(options);
    }
    catch (err) {
        console.error(`Error: ${err.message}`);
        process.exit(1);
    }
});
program
    .command('history <id>')
    .description('Show price history for an item')
    .action((id) => {
    (0, history_1.historyCommand)(id);
});
program.parse();
//# sourceMappingURL=index.js.map