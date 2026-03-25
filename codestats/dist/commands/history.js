"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getHistory = getHistory;
exports.printHistory = printHistory;
const child_process_1 = require("child_process");
const chalk_1 = __importDefault(require("chalk"));
function getHistory(dir, limit = 30) {
    try {
        // Check if it's a git repo
        (0, child_process_1.execSync)("git rev-parse --is-inside-work-tree", { cwd: dir, stdio: "pipe" });
    }
    catch {
        return [];
    }
    const results = [];
    try {
        const log = (0, child_process_1.execSync)(`git log --pretty=format:"%H|%aI" --shortstat -n ${limit}`, { cwd: dir, encoding: "utf-8", maxBuffer: 10 * 1024 * 1024 });
        const lines = log.trim().split("\n");
        let currentHash = "";
        let currentDate = "";
        for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed)
                continue;
            if (trimmed.includes("|")) {
                const parts = trimmed.split("|");
                currentHash = parts[0];
                currentDate = parts[1].substring(0, 10); // YYYY-MM-DD
            }
            else if (trimmed.includes("file") || trimmed.includes("insertion") || trimmed.includes("deletion")) {
                const filesMatch = trimmed.match(/(\d+)\s+files?\s+changed/);
                const insertMatch = trimmed.match(/(\d+)\s+insertions?/);
                const deleteMatch = trimmed.match(/(\d+)\s+deletions?/);
                results.push({
                    date: currentDate,
                    hash: currentHash.substring(0, 7),
                    filesChanged: filesMatch ? parseInt(filesMatch[1]) : 0,
                    insertions: insertMatch ? parseInt(insertMatch[1]) : 0,
                    deletions: deleteMatch ? parseInt(deleteMatch[1]) : 0,
                });
            }
        }
    }
    catch {
        return [];
    }
    return results;
}
function makeSparkline(values, width = 30) {
    if (values.length === 0)
        return "";
    const max = Math.max(...values, 1);
    const chars = ["\u2581", "\u2582", "\u2583", "\u2584", "\u2585", "\u2586", "\u2587", "\u2588"];
    return values.map(v => {
        const idx = Math.min(Math.floor((v / max) * (chars.length - 1)), chars.length - 1);
        return chalk_1.default.cyan(chars[idx]);
    }).join("");
}
function printHistory(results) {
    console.log();
    console.log(chalk_1.default.bold.white("  Git History (Lines Changed Over Time)"));
    console.log(chalk_1.default.gray("  " + "\u2500".repeat(50)));
    console.log();
    if (results.length === 0) {
        console.log(chalk_1.default.yellow("  Not a git repository or no commit history found."));
        console.log();
        return;
    }
    // Show sparklines
    const insertions = results.map(r => r.insertions).reverse();
    const deletions = results.map(r => r.deletions).reverse();
    console.log(`  ${chalk_1.default.green("Insertions:")} ${makeSparkline(insertions)}`);
    console.log(`  ${chalk_1.default.red("Deletions:")}  ${makeSparkline(deletions)}`);
    console.log();
    // Show recent commits
    const recent = results.slice(0, 15);
    for (const entry of recent) {
        const addBar = chalk_1.default.green("+".repeat(Math.min(Math.ceil(entry.insertions / 50), 30)));
        const delBar = chalk_1.default.red("-".repeat(Math.min(Math.ceil(entry.deletions / 50), 30)));
        console.log(`  ${chalk_1.default.gray(entry.date)} ${chalk_1.default.gray(entry.hash)} ` +
            `${chalk_1.default.gray(String(entry.filesChanged).padStart(4))} files ` +
            `${chalk_1.default.green("+" + String(entry.insertions).padStart(5))} ` +
            `${chalk_1.default.red("-" + String(entry.deletions).padStart(5))} ` +
            `${addBar}${delBar}`);
    }
    console.log();
    // Summary
    const totalIns = results.reduce((s, r) => s + r.insertions, 0);
    const totalDel = results.reduce((s, r) => s + r.deletions, 0);
    const totalFiles = results.reduce((s, r) => s + r.filesChanged, 0);
    console.log(`  ${chalk_1.default.gray("Period:")} ${results[results.length - 1]?.date} to ${results[0]?.date}`);
    console.log(`  ${chalk_1.default.gray("Commits:")} ${results.length}`);
    console.log(`  ${chalk_1.default.gray("Total:")} ${chalk_1.default.green("+" + totalIns.toLocaleString())} ${chalk_1.default.red("-" + totalDel.toLocaleString())} across ${totalFiles.toLocaleString()} file changes`);
    console.log();
}
//# sourceMappingURL=history.js.map