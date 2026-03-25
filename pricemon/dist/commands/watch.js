"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.watchCommand = watchCommand;
const chalk_1 = __importDefault(require("chalk"));
const store_1 = require("../store");
const check_1 = require("./check");
async function watchCommand(options) {
    const intervalMinutes = parseInt(options.interval || '5', 10);
    const intervalMs = intervalMinutes * 60 * 1000;
    const items = (0, store_1.getAllItems)();
    if (items.length === 0) {
        console.log(chalk_1.default.yellow('No items tracked. Use "pricemon add" to add one.'));
        return;
    }
    console.log(chalk_1.default.cyan(`Watching ${items.length} item(s) every ${intervalMinutes} minute(s). Press Ctrl+C to stop.\n`));
    // Initial check
    await runCheck();
    // Set up interval
    const timer = setInterval(runCheck, intervalMs);
    // Handle graceful shutdown
    process.on('SIGINT', () => {
        clearInterval(timer);
        console.log(chalk_1.default.gray('\nStopped watching.'));
        process.exit(0);
    });
    process.on('SIGTERM', () => {
        clearInterval(timer);
        process.exit(0);
    });
}
async function runCheck() {
    const items = (0, store_1.getAllItems)();
    const now = new Date().toLocaleString();
    console.log(chalk_1.default.gray(`\n[${now}] Checking ${items.length} item(s)...`));
    for (const item of items) {
        await (0, check_1.checkItem)(item, true);
    }
}
//# sourceMappingURL=watch.js.map