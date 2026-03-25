"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sortCommand = sortCommand;
const parser_1 = require("../parser");
const formatter_1 = require("../formatter");
async function sortCommand(file, options) {
    const data = await (0, parser_1.readInput)(file);
    const sortCol = data.headers.find((h) => h.toLowerCase() === options.by.toLowerCase());
    if (!sortCol) {
        console.error(`Error: Column "${options.by}" not found. Available: ${data.headers.join(', ')}`);
        process.exit(1);
    }
    const sorted = [...data.rows].sort((a, b) => {
        const va = a[sortCol] ?? '';
        const vb = b[sortCol] ?? '';
        let cmp;
        if ((0, parser_1.isNumeric)(va) && (0, parser_1.isNumeric)(vb)) {
            cmp = (0, parser_1.toNumber)(va) - (0, parser_1.toNumber)(vb);
        }
        else {
            cmp = va.localeCompare(vb, undefined, { numeric: true, sensitivity: 'base' });
        }
        return options.desc ? -cmp : cmp;
    });
    const result = { headers: data.headers, rows: sorted };
    if (options.csv) {
        console.log((0, formatter_1.toCSVString)(result));
    }
    else {
        (0, formatter_1.printTable)(result);
    }
}
//# sourceMappingURL=sort.js.map