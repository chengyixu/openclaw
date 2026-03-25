"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.compareBranches = compareBranches;
exports.printCompare = printCompare;
const child_process_1 = require("child_process");
const path = __importStar(require("path"));
const chalk_1 = __importDefault(require("chalk"));
const cli_table3_1 = __importDefault(require("cli-table3"));
const languages_1 = require("../languages");
function compareBranches(dir, range) {
    try {
        (0, child_process_1.execSync)("git rev-parse --is-inside-work-tree", { cwd: dir, stdio: "pipe" });
    }
    catch {
        return {
            range,
            totalInsertions: 0,
            totalDeletions: 0,
            filesChanged: 0,
            commits: 0,
            fileChanges: [],
            languageSummary: [],
        };
    }
    // Get commit count
    let commits = 0;
    try {
        const countOutput = (0, child_process_1.execSync)(`git rev-list --count ${range}`, { cwd: dir, encoding: "utf-8" }).trim();
        commits = parseInt(countOutput) || 0;
    }
    catch {
        // range may be invalid
    }
    // Get diff stats
    const fileChanges = [];
    try {
        const diffOutput = (0, child_process_1.execSync)(`git diff --numstat ${range}`, { cwd: dir, encoding: "utf-8" });
        const lines = diffOutput.trim().split("\n").filter(l => l.trim());
        for (const line of lines) {
            const parts = line.split("\t");
            if (parts.length < 3)
                continue;
            const insertions = parts[0] === "-" ? 0 : parseInt(parts[0]) || 0;
            const deletions = parts[1] === "-" ? 0 : parseInt(parts[1]) || 0;
            const file = parts[2];
            const ext = path.extname(file);
            const lang = (0, languages_1.getLanguageByExtension)(ext);
            // Determine status
            let status = "modified";
            if (insertions > 0 && deletions === 0)
                status = "added";
            if (insertions === 0 && deletions > 0)
                status = "deleted";
            fileChanges.push({
                file,
                language: lang?.name || "Other",
                insertions,
                deletions,
                status,
            });
        }
    }
    catch {
        // diff failed
    }
    // Check for renamed/added/deleted files
    try {
        const statusOutput = (0, child_process_1.execSync)(`git diff --name-status ${range}`, { cwd: dir, encoding: "utf-8" });
        const statusLines = statusOutput.trim().split("\n").filter(l => l.trim());
        for (const line of statusLines) {
            const parts = line.split("\t");
            if (parts.length < 2)
                continue;
            const status = parts[0];
            const file = parts[parts.length - 1];
            const existing = fileChanges.find(f => f.file === file);
            if (existing) {
                if (status.startsWith("A"))
                    existing.status = "added";
                else if (status.startsWith("D"))
                    existing.status = "deleted";
                else if (status.startsWith("R"))
                    existing.status = "renamed";
            }
        }
    }
    catch {
        // ignore
    }
    // Build language summary
    const langMap = new Map();
    for (const fc of fileChanges) {
        const entry = langMap.get(fc.language) || { insertions: 0, deletions: 0, files: 0 };
        entry.insertions += fc.insertions;
        entry.deletions += fc.deletions;
        entry.files++;
        langMap.set(fc.language, entry);
    }
    const languageSummary = Array.from(langMap.entries())
        .map(([language, data]) => ({ language, ...data }))
        .sort((a, b) => (b.insertions + b.deletions) - (a.insertions + a.deletions));
    const totalInsertions = fileChanges.reduce((s, f) => s + f.insertions, 0);
    const totalDeletions = fileChanges.reduce((s, f) => s + f.deletions, 0);
    return {
        range,
        totalInsertions,
        totalDeletions,
        filesChanged: fileChanges.length,
        commits,
        fileChanges: fileChanges.sort((a, b) => (b.insertions + b.deletions) - (a.insertions + a.deletions)),
        languageSummary,
    };
}
function statusIcon(status) {
    switch (status) {
        case "added": return chalk_1.default.green("A");
        case "deleted": return chalk_1.default.red("D");
        case "renamed": return chalk_1.default.blue("R");
        default: return chalk_1.default.yellow("M");
    }
}
function printCompare(result) {
    console.log();
    console.log(chalk_1.default.bold.white(`  Branch Comparison: ${result.range}`));
    console.log(chalk_1.default.gray("  " + "\u2500".repeat(50)));
    console.log();
    if (result.fileChanges.length === 0) {
        console.log(chalk_1.default.yellow("  No changes found. Is the range valid?"));
        console.log();
        return;
    }
    console.log(`  ${chalk_1.default.gray("Commits:")}        ${chalk_1.default.white.bold(result.commits.toLocaleString())}`);
    console.log(`  ${chalk_1.default.gray("Files changed:")}  ${chalk_1.default.white.bold(result.filesChanged.toLocaleString())}`);
    console.log(`  ${chalk_1.default.gray("Insertions:")}     ${chalk_1.default.green.bold("+" + result.totalInsertions.toLocaleString())}`);
    console.log(`  ${chalk_1.default.gray("Deletions:")}      ${chalk_1.default.red.bold("-" + result.totalDeletions.toLocaleString())}`);
    console.log(`  ${chalk_1.default.gray("Net:")}            ${chalk_1.default.white.bold((result.totalInsertions - result.totalDeletions).toLocaleString())}`);
    console.log();
    // Language breakdown
    if (result.languageSummary.length > 0) {
        console.log(chalk_1.default.bold.white("  By Language:"));
        const langTable = new cli_table3_1.default({
            head: [chalk_1.default.gray("Language"), chalk_1.default.gray("Files"), chalk_1.default.gray("Insertions"), chalk_1.default.gray("Deletions"), chalk_1.default.gray("Net")],
            style: { head: [], border: ["gray"] },
            colAligns: ["left", "right", "right", "right", "right"],
        });
        for (const lang of result.languageSummary) {
            langTable.push([
                lang.language,
                lang.files.toString(),
                chalk_1.default.green("+" + lang.insertions.toLocaleString()),
                chalk_1.default.red("-" + lang.deletions.toLocaleString()),
                (lang.insertions - lang.deletions).toLocaleString(),
            ]);
        }
        console.log(langTable.toString());
        console.log();
    }
    // Top changed files
    console.log(chalk_1.default.bold.white("  Top Changed Files:"));
    const top = result.fileChanges.slice(0, 20);
    for (const fc of top) {
        const total = fc.insertions + fc.deletions;
        const addBar = chalk_1.default.green("+".repeat(Math.min(Math.ceil(fc.insertions / 20), 25)));
        const delBar = chalk_1.default.red("-".repeat(Math.min(Math.ceil(fc.deletions / 20), 25)));
        console.log(`  ${statusIcon(fc.status)} ${chalk_1.default.white(fc.file)} ` +
            `${chalk_1.default.green("+" + fc.insertions)} ${chalk_1.default.red("-" + fc.deletions)} ` +
            `${addBar}${delBar}`);
    }
    if (result.fileChanges.length > 20) {
        console.log(chalk_1.default.gray(`  ... and ${result.fileChanges.length - 20} more files`));
    }
    console.log();
}
//# sourceMappingURL=compare.js.map