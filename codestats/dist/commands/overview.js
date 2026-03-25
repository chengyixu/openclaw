"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.computeOverview = computeOverview;
exports.printOverview = printOverview;
const chalk_1 = __importDefault(require("chalk"));
const cli_table3_1 = __importDefault(require("cli-table3"));
const scanner_1 = require("../scanner");
function computeOverview(dir, excludes, filterLang) {
    let files = (0, scanner_1.scanDirectory)(dir, excludes);
    if (filterLang) {
        const lower = filterLang.toLowerCase();
        files = files.filter(f => f.language && f.language.name.toLowerCase() === lower);
    }
    const langMap = new Map();
    let totalFiles = 0;
    let totalLines = 0;
    let totalCodeLines = 0;
    let totalBlankLines = 0;
    let totalCommentLines = 0;
    let totalSize = 0;
    for (const f of files) {
        totalFiles++;
        totalLines += f.lines;
        totalCodeLines += f.codeLines;
        totalBlankLines += f.blankLines;
        totalCommentLines += f.commentLines;
        totalSize += f.size;
        const langName = f.language?.name || "Other";
        const entry = langMap.get(langName) || { files: 0, lines: 0, codeLines: 0, blankLines: 0, commentLines: 0 };
        entry.files++;
        entry.lines += f.lines;
        entry.codeLines += f.codeLines;
        entry.blankLines += f.blankLines;
        entry.commentLines += f.commentLines;
        langMap.set(langName, entry);
    }
    const languages = Array.from(langMap.entries())
        .map(([name, data]) => ({
        name,
        ...data,
        percentage: totalCodeLines > 0 ? (data.codeLines / totalCodeLines) * 100 : 0,
    }))
        .sort((a, b) => b.codeLines - a.codeLines);
    return { totalFiles, totalLines, totalCodeLines, totalBlankLines, totalCommentLines, totalSize, languages };
}
function formatSize(bytes) {
    if (bytes < 1024)
        return `${bytes} B`;
    if (bytes < 1024 * 1024)
        return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
function makeBar(pct, width = 20) {
    const filled = Math.round((pct / 100) * width);
    return chalk_1.default.cyan("\u2588".repeat(filled)) + chalk_1.default.gray("\u2591".repeat(width - filled));
}
function printOverview(result) {
    console.log();
    console.log(chalk_1.default.bold.white("  Codebase Overview"));
    console.log(chalk_1.default.gray("  " + "\u2500".repeat(50)));
    console.log();
    console.log(`  ${chalk_1.default.gray("Files:")}        ${chalk_1.default.white.bold(result.totalFiles.toLocaleString())}`);
    console.log(`  ${chalk_1.default.gray("Lines:")}        ${chalk_1.default.white.bold(result.totalLines.toLocaleString())}`);
    console.log(`  ${chalk_1.default.gray("Code:")}         ${chalk_1.default.green.bold(result.totalCodeLines.toLocaleString())}`);
    console.log(`  ${chalk_1.default.gray("Comments:")}     ${chalk_1.default.yellow.bold(result.totalCommentLines.toLocaleString())}`);
    console.log(`  ${chalk_1.default.gray("Blank:")}        ${chalk_1.default.gray(result.totalBlankLines.toLocaleString())}`);
    console.log(`  ${chalk_1.default.gray("Size:")}         ${chalk_1.default.white(formatSize(result.totalSize))}`);
    console.log();
    if (result.languages.length === 0) {
        console.log(chalk_1.default.yellow("  No recognized source files found."));
        return;
    }
    const table = new cli_table3_1.default({
        head: [
            chalk_1.default.gray("Language"),
            chalk_1.default.gray("Files"),
            chalk_1.default.gray("Code"),
            chalk_1.default.gray("Comments"),
            chalk_1.default.gray("Blank"),
            chalk_1.default.gray("%"),
            chalk_1.default.gray(""),
        ],
        style: { head: [], border: ["gray"] },
        colAligns: ["left", "right", "right", "right", "right", "right", "left"],
    });
    for (const lang of result.languages) {
        table.push([
            chalk_1.default.white.bold(lang.name),
            lang.files.toLocaleString(),
            chalk_1.default.green(lang.codeLines.toLocaleString()),
            chalk_1.default.yellow(lang.commentLines.toLocaleString()),
            chalk_1.default.gray(lang.blankLines.toLocaleString()),
            lang.percentage.toFixed(1) + "%",
            makeBar(lang.percentage),
        ]);
    }
    console.log(table.toString());
    console.log();
}
//# sourceMappingURL=overview.js.map