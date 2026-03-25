"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.analyzeSizes = analyzeSizes;
exports.printSizes = printSizes;
const chalk_1 = __importDefault(require("chalk"));
const cli_table3_1 = __importDefault(require("cli-table3"));
const scanner_1 = require("../scanner");
function formatSize(bytes) {
    if (bytes < 1024)
        return `${bytes} B`;
    if (bytes < 1024 * 1024)
        return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
function analyzeSizes(dir, excludes) {
    const files = (0, scanner_1.scanDirectory)(dir, excludes);
    return files
        .map(f => ({
        relativePath: f.relativePath,
        language: f.language?.name || "Other",
        size: f.size,
        lines: f.lines,
        codeLines: f.codeLines,
    }))
        .sort((a, b) => b.size - a.size);
}
function printSizes(results, limit = 25) {
    console.log();
    console.log(chalk_1.default.bold.white("  Largest Files"));
    console.log(chalk_1.default.gray("  " + "\u2500".repeat(50)));
    console.log();
    if (results.length === 0) {
        console.log(chalk_1.default.yellow("  No files found."));
        return;
    }
    const top = results.slice(0, limit);
    const table = new cli_table3_1.default({
        head: [
            chalk_1.default.gray("#"),
            chalk_1.default.gray("File"),
            chalk_1.default.gray("Language"),
            chalk_1.default.gray("Size"),
            chalk_1.default.gray("Lines"),
            chalk_1.default.gray("Code"),
        ],
        style: { head: [], border: ["gray"] },
        colAligns: ["right", "left", "left", "right", "right", "right"],
        colWidths: [5, 45, 14, 12, 10, 10],
        wordWrap: true,
    });
    for (let i = 0; i < top.length; i++) {
        const f = top[i];
        const sizeStr = f.size > 100 * 1024
            ? chalk_1.default.red.bold(formatSize(f.size))
            : f.size > 50 * 1024
                ? chalk_1.default.yellow(formatSize(f.size))
                : chalk_1.default.white(formatSize(f.size));
        table.push([
            chalk_1.default.gray((i + 1).toString()),
            f.relativePath,
            f.language,
            sizeStr,
            f.lines.toLocaleString(),
            chalk_1.default.green(f.codeLines.toLocaleString()),
        ]);
    }
    console.log(table.toString());
    console.log();
    const totalSize = results.reduce((s, f) => s + f.size, 0);
    const topSize = top.reduce((s, f) => s + f.size, 0);
    console.log(`  ${chalk_1.default.gray("Total files:")} ${results.length.toLocaleString()}`);
    console.log(`  ${chalk_1.default.gray("Total size:")} ${formatSize(totalSize)}`);
    console.log(`  ${chalk_1.default.gray(`Top ${top.length} represent:`)} ${((topSize / totalSize) * 100).toFixed(1)}% of total size`);
    console.log();
}
//# sourceMappingURL=size.js.map