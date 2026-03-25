"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.countCommand = countCommand;
const parser_1 = require("../parser");
async function countCommand(file) {
    const data = await (0, parser_1.readInput)(file);
    console.log(data.rows.length);
}
//# sourceMappingURL=count.js.map