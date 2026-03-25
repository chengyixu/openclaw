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
exports.findDuplicates = findDuplicates;
exports.printDuplicates = printDuplicates;
const fs = __importStar(require("fs"));
const crypto = __importStar(require("crypto"));
const chalk_1 = __importDefault(require("chalk"));
const scanner_1 = require("../scanner");
function hashBlock(lines) {
    const normalized = lines.map(l => l.trim()).join("\n");
    return crypto.createHash("md5").update(normalized).digest("hex");
}
function findDuplicates(dir, excludes, minLines = 6) {
    const files = (0, scanner_1.scanDirectory)(dir, excludes);
    const codeFiles = files.filter(f => f.language && f.codeLines > 0);
    const blockMap = new Map();
    for (const file of codeFiles) {
        let content;
        try {
            content = fs.readFileSync(file.filePath, "utf-8");
        }
        catch {
            continue;
        }
        const lines = content.split("\n");
        // Sliding window approach
        for (let i = 0; i <= lines.length - minLines; i++) {
            const window = lines.slice(i, i + minLines);
            // Skip blocks that are mostly blank/trivial
            const nonBlank = window.filter(l => l.trim().length > 2);
            if (nonBlank.length < minLines * 0.6)
                continue;
            const hash = hashBlock(window);
            if (!blockMap.has(hash)) {
                blockMap.set(hash, {
                    block: window.join("\n"),
                    occurrences: [{ file: file.relativePath, startLine: i + 1 }],
                });
            }
            else {
                const entry = blockMap.get(hash);
                // Don't add overlapping occurrences from same file
                const last = entry.occurrences[entry.occurrences.length - 1];
                if (last.file === file.relativePath && Math.abs(last.startLine - (i + 1)) < minLines) {
                    continue;
                }
                entry.occurrences.push({ file: file.relativePath, startLine: i + 1 });
            }
        }
    }
    const duplicates = [];
    for (const [hash, data] of blockMap.entries()) {
        if (data.occurrences.length >= 2) {
            duplicates.push({
                hash,
                lineCount: minLines,
                block: data.block,
                occurrences: data.occurrences,
            });
        }
    }
    // Sort by number of occurrences descending
    return duplicates.sort((a, b) => b.occurrences.length - a.occurrences.length);
}
function printDuplicates(results, limit = 15) {
    console.log();
    console.log(chalk_1.default.bold.white("  Duplicate Code Detection"));
    console.log(chalk_1.default.gray("  " + "\u2500".repeat(50)));
    console.log();
    if (results.length === 0) {
        console.log(chalk_1.default.green("  No significant duplicate code blocks found."));
        console.log();
        return;
    }
    console.log(`  ${chalk_1.default.gray("Duplicate groups found:")} ${chalk_1.default.white.bold(results.length.toLocaleString())}`);
    console.log();
    const top = results.slice(0, limit);
    for (let i = 0; i < top.length; i++) {
        const dup = top[i];
        console.log(chalk_1.default.yellow.bold(`  Group ${i + 1}`) + chalk_1.default.gray(` (${dup.occurrences.length} occurrences, ${dup.lineCount} lines)`));
        for (const occ of dup.occurrences.slice(0, 5)) {
            console.log(`    ${chalk_1.default.cyan(occ.file)}${chalk_1.default.gray(":")}${chalk_1.default.white(occ.startLine.toString())}`);
        }
        if (dup.occurrences.length > 5) {
            console.log(chalk_1.default.gray(`    ... and ${dup.occurrences.length - 5} more`));
        }
        // Show a preview of the block
        const preview = dup.block.split("\n").slice(0, 4).map(l => chalk_1.default.gray("    | " + l)).join("\n");
        console.log(preview);
        console.log();
    }
    if (results.length > limit) {
        console.log(chalk_1.default.gray(`  Showing ${limit} of ${results.length} groups. Use --json for full output.`));
    }
    console.log();
}
//# sourceMappingURL=duplicates.js.map