"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.printTable = printTable;
exports.toCSVString = toCSVString;
const chalk_1 = __importDefault(require("chalk"));
const cli_table3_1 = __importDefault(require("cli-table3"));
const parser_1 = require("./parser");
function printTable(data, options = {}) {
    if (data.headers.length === 0) {
        console.log('(empty)');
        return;
    }
    const table = new cli_table3_1.default({
        head: data.headers.map((h) => chalk_1.default.cyan.bold(h)),
        style: {
            head: [],
            border: ['grey'],
        },
    });
    for (const row of data.rows) {
        const values = data.headers.map((h) => {
            const val = row[h] ?? '';
            if ((0, parser_1.isNumeric)(val)) {
                return chalk_1.default.yellow(val);
            }
            if (val.toLowerCase() === 'true' || val.toLowerCase() === 'false') {
                return chalk_1.default.magenta(val);
            }
            return val;
        });
        table.push(values);
    }
    console.log(table.toString());
}
function toCSVString(data) {
    const escape = (v) => {
        if (v.includes(',') || v.includes('"') || v.includes('\n')) {
            return '"' + v.replace(/"/g, '""') + '"';
        }
        return v;
    };
    const lines = [];
    lines.push(data.headers.map(escape).join(','));
    for (const row of data.rows) {
        lines.push(data.headers.map((h) => escape(row[h] ?? '')).join(','));
    }
    return lines.join('\n');
}
//# sourceMappingURL=formatter.js.map