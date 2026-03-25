"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.historyCommand = historyCommand;
const chalk_1 = __importDefault(require("chalk"));
const store_1 = require("../store");
function historyCommand(idOrName) {
    const items = (0, store_1.getAllItems)();
    // Try matching by ID first
    let found = items.find((i) => i.id === idOrName);
    // Then try by name (case-insensitive partial match)
    if (!found) {
        found = items.find((i) => i.name.toLowerCase().includes(idOrName.toLowerCase()));
    }
    if (!found) {
        console.log(chalk_1.default.red(`No item found matching "${idOrName}".`));
        console.log(chalk_1.default.gray('Use "pricemon list" to see all tracked items.'));
        return;
    }
    console.log(chalk_1.default.cyan(`\nPrice History: ${found.name}\n`));
    console.log(chalk_1.default.gray(`URL: ${found.url}`));
    console.log(chalk_1.default.gray(`Selector: ${found.selector}\n`));
    if (!found.history || found.history.length === 0) {
        console.log(chalk_1.default.yellow('No price history recorded yet.'));
        return;
    }
    for (let i = 0; i < found.history.length; i++) {
        const entry = found.history[i];
        const date = new Date(entry.timestamp).toLocaleString();
        const prev = i > 0 ? found.history[i - 1].price : null;
        const changed = prev && prev !== entry.price;
        if (changed) {
            console.log(`  ${chalk_1.default.gray(date)}  ${chalk_1.default.yellow(prev + ' → ' + entry.price)}`);
        }
        else {
            console.log(`  ${chalk_1.default.gray(date)}  ${chalk_1.default.green(entry.price)}`);
        }
    }
    console.log();
}
//# sourceMappingURL=history.js.map