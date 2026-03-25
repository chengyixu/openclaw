"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.uniqueCommand = uniqueCommand;
const chalk_1 = __importDefault(require("chalk"));
const parser_1 = require("../parser");
async function uniqueCommand(file, options) {
    const data = await (0, parser_1.readInput)(file);
    const col = data.headers.find((h) => h.toLowerCase() === options.column.toLowerCase());
    if (!col) {
        console.error(`Error: Column "${options.column}" not found. Available: ${data.headers.join(', ')}`);
        process.exit(1);
    }
    const valueCounts = new Map();
    for (const row of data.rows) {
        const val = row[col] ?? '';
        valueCounts.set(val, (valueCounts.get(val) ?? 0) + 1);
    }
    // Sort by count descending
    const sorted = [...valueCounts.entries()].sort((a, b) => b[1] - a[1]);
    if (options.count) {
        console.log(chalk_1.default.cyan.bold(`\nUnique values in "${col}" (${sorted.length} distinct):\n`));
        for (const [value, count] of sorted) {
            const display = value === '' ? chalk_1.default.dim('(empty)') : value;
            console.log(`  ${display}  ${chalk_1.default.grey('x')} ${chalk_1.default.yellow(String(count))}`);
        }
    }
    else {
        for (const [value] of sorted) {
            console.log(value);
        }
    }
}
//# sourceMappingURL=unique.js.map