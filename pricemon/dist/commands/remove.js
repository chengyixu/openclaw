"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.removeCommand = removeCommand;
const chalk_1 = __importDefault(require("chalk"));
const store_1 = require("../store");
function removeCommand(idOrName) {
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
    const removed = (0, store_1.removeItem)(found.id);
    if (removed) {
        console.log(chalk_1.default.green(`Removed "${found.name}" (${found.id}).`));
    }
    else {
        console.log(chalk_1.default.red('Failed to remove item.'));
    }
}
//# sourceMappingURL=remove.js.map