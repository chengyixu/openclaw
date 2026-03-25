"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.viewCommand = viewCommand;
const parser_1 = require("../parser");
const formatter_1 = require("../formatter");
async function viewCommand(file) {
    const data = await (0, parser_1.readInput)(file);
    (0, formatter_1.printTable)(data);
}
//# sourceMappingURL=view.js.map