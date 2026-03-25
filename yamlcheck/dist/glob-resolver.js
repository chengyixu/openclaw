"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveGlobs = resolveGlobs;
const glob_1 = require("glob");
async function resolveGlobs(patterns) {
    const files = new Set();
    for (const pattern of patterns) {
        const matches = await (0, glob_1.glob)(pattern, { nodir: true });
        for (const match of matches) {
            files.add(match);
        }
    }
    return Array.from(files).sort();
}
//# sourceMappingURL=glob-resolver.js.map