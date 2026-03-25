"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.listCommand = listCommand;
const chalk_1 = __importDefault(require("chalk"));
const store_1 = require("../store");
function listCommand() {
    const items = (0, store_1.getAllItems)();
    if (items.length === 0) {
        console.log(chalk_1.default.yellow('No items tracked. Use "pricemon add" to add one.'));
        return;
    }
    console.log(chalk_1.default.cyan(`\nTracked Items (${items.length}):\n`));
    for (const item of items) {
        const priceStr = item.currentPrice
            ? chalk_1.default.green(item.currentPrice)
            : chalk_1.default.gray('(no price yet)');
        const changeStr = item.previousPrice && item.previousPrice !== item.currentPrice
            ? chalk_1.default.yellow(` (was: ${item.previousPrice})`)
            : '';
        const checkedStr = item.lastChecked
            ? chalk_1.default.gray(` — last checked: ${new Date(item.lastChecked).toLocaleString()}`)
            : '';
        const methodStr = item.useCDP ? chalk_1.default.gray(' [CDP]') : '';
        console.log(`  ${chalk_1.default.bold(item.name)} ${priceStr}${changeStr}${checkedStr}${methodStr}`);
        console.log(chalk_1.default.gray(`    URL: ${item.url}`));
        console.log(chalk_1.default.gray(`    Selector: ${item.selector}`));
        console.log(chalk_1.default.gray(`    ID: ${item.id}`));
        console.log();
    }
}
//# sourceMappingURL=list.js.map