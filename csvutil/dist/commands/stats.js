"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.statsCommand = statsCommand;
const chalk_1 = __importDefault(require("chalk"));
const cli_table3_1 = __importDefault(require("cli-table3"));
const parser_1 = require("../parser");
async function statsCommand(file) {
    const data = await (0, parser_1.readInput)(file);
    if (data.rows.length === 0) {
        console.log('No data.');
        return;
    }
    const table = new cli_table3_1.default({
        head: [
            chalk_1.default.cyan.bold('Column'),
            chalk_1.default.cyan.bold('Type'),
            chalk_1.default.cyan.bold('Count'),
            chalk_1.default.cyan.bold('Unique'),
            chalk_1.default.cyan.bold('Missing'),
            chalk_1.default.cyan.bold('Min'),
            chalk_1.default.cyan.bold('Max'),
            chalk_1.default.cyan.bold('Avg'),
            chalk_1.default.cyan.bold('Sum'),
        ],
        style: { head: [], border: ['grey'] },
    });
    for (const col of data.headers) {
        const values = data.rows.map((r) => r[col] ?? '');
        const nonEmpty = values.filter((v) => v.trim() !== '');
        const numericValues = nonEmpty.filter(parser_1.isNumeric).map(parser_1.toNumber);
        const uniqueCount = new Set(values).size;
        const missingCount = values.length - nonEmpty.length;
        const isNumCol = numericValues.length > nonEmpty.length * 0.5; // >50% numeric
        let type = 'string';
        let min = '-';
        let max = '-';
        let avg = '-';
        let sum = '-';
        if (isNumCol && numericValues.length > 0) {
            type = 'number';
            const sorted = [...numericValues].sort((a, b) => a - b);
            min = String(sorted[0]);
            max = String(sorted[sorted.length - 1]);
            const s = numericValues.reduce((a, b) => a + b, 0);
            avg = (s / numericValues.length).toFixed(2);
            sum = String(Math.round(s * 100) / 100);
        }
        else if (nonEmpty.length > 0) {
            const sorted = [...nonEmpty].sort();
            min = sorted[0];
            max = sorted[sorted.length - 1];
        }
        table.push([
            chalk_1.default.white.bold(col),
            type === 'number' ? chalk_1.default.yellow(type) : chalk_1.default.green(type),
            String(nonEmpty.length),
            String(uniqueCount),
            String(missingCount),
            min,
            max,
            avg,
            sum,
        ]);
    }
    console.log(chalk_1.default.bold(`\nStats for ${data.rows.length} rows, ${data.headers.length} columns:\n`));
    console.log(table.toString());
}
//# sourceMappingURL=stats.js.map