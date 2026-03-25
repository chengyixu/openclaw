"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.headCommand = headCommand;
exports.tailCommand = tailCommand;
const parser_1 = require("../parser");
const formatter_1 = require("../formatter");
async function headCommand(file, options) {
    const data = await (0, parser_1.readInput)(file);
    const count = parseInt(options.n, 10) || 10;
    const result = {
        headers: data.headers,
        rows: data.rows.slice(0, count),
    };
    if (options.csv) {
        console.log((0, formatter_1.toCSVString)(result));
    }
    else {
        (0, formatter_1.printTable)(result);
        console.log(`\nShowing first ${Math.min(count, data.rows.length)} of ${data.rows.length} rows.`);
    }
}
async function tailCommand(file, options) {
    const data = await (0, parser_1.readInput)(file);
    const count = parseInt(options.n, 10) || 10;
    const result = {
        headers: data.headers,
        rows: data.rows.slice(-count),
    };
    if (options.csv) {
        console.log((0, formatter_1.toCSVString)(result));
    }
    else {
        (0, formatter_1.printTable)(result);
        console.log(`\nShowing last ${Math.min(count, data.rows.length)} of ${data.rows.length} rows.`);
    }
}
//# sourceMappingURL=head.js.map