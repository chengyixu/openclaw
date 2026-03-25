"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.selectCommand = selectCommand;
const parser_1 = require("../parser");
const formatter_1 = require("../formatter");
async function selectCommand(file, columns, options) {
    const data = await (0, parser_1.readInput)(file);
    const selectedCols = columns.split(',').map((c) => c.trim());
    // Validate columns exist (case-insensitive matching)
    const resolvedCols = [];
    for (const col of selectedCols) {
        const found = data.headers.find((h) => h.toLowerCase() === col.toLowerCase());
        if (!found) {
            console.error(`Error: Column "${col}" not found. Available: ${data.headers.join(', ')}`);
            process.exit(1);
        }
        resolvedCols.push(found);
    }
    const result = {
        headers: resolvedCols,
        rows: data.rows.map((row) => {
            const obj = {};
            resolvedCols.forEach((c) => {
                obj[c] = row[c] ?? '';
            });
            return obj;
        }),
    };
    if (options.csv) {
        console.log((0, formatter_1.toCSVString)(result));
    }
    else {
        (0, formatter_1.printTable)(result);
    }
}
//# sourceMappingURL=select.js.map