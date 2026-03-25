"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkCommand = checkCommand;
exports.checkItem = checkItem;
const chalk_1 = __importDefault(require("chalk"));
const store_1 = require("../store");
const fetcher_1 = require("../fetcher");
const notify_1 = require("../notify");
async function checkCommand() {
    const items = (0, store_1.getAllItems)();
    if (items.length === 0) {
        console.log(chalk_1.default.yellow('No items tracked. Use "pricemon add" to add one.'));
        return;
    }
    console.log(chalk_1.default.cyan(`Checking ${items.length} tracked item(s)...\n`));
    for (const item of items) {
        await checkItem(item);
    }
}
async function checkItem(item, notify = true) {
    process.stdout.write(chalk_1.default.gray(`  Checking "${item.name}"... `));
    const result = await (0, fetcher_1.fetchPrice)(item.url, item.selector, item.useCDP);
    if (!result.price) {
        console.log(chalk_1.default.red(`FAILED (${result.error})`));
        return;
    }
    const oldPrice = item.currentPrice;
    const newPrice = result.price;
    const changed = oldPrice !== null && oldPrice !== newPrice;
    const history = item.history || [];
    history.push({ price: newPrice, timestamp: new Date().toISOString() });
    (0, store_1.updateItem)(item.id, {
        previousPrice: oldPrice,
        currentPrice: newPrice,
        lastChecked: new Date().toISOString(),
        history,
    });
    if (changed) {
        console.log(chalk_1.default.yellow(`CHANGED: ${oldPrice} → ${chalk_1.default.bold(newPrice)}`) +
            chalk_1.default.gray(` [${result.method}]`));
        if (notify) {
            (0, notify_1.sendNotification)(item, oldPrice, newPrice);
        }
    }
    else {
        console.log(chalk_1.default.green(`${newPrice}`) +
            chalk_1.default.gray(` (unchanged) [${result.method}]`));
    }
}
//# sourceMappingURL=check.js.map