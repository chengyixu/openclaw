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
exports.analyzeComplexity = analyzeComplexity;
exports.printComplexity = printComplexity;
const fs = __importStar(require("fs"));
const chalk_1 = __importDefault(require("chalk"));
const cli_table3_1 = __importDefault(require("cli-table3"));
const scanner_1 = require("../scanner");
const COMPLEXITY_KEYWORDS = [
    /\bif\b/g,
    /\belse\s+if\b/g,
    /\bwhile\b/g,
    /\bfor\b/g,
    /\bcase\b/g,
    /\bcatch\b/g,
    /\b\?\?/g,
    /\?\./g,
    /&&/g,
    /\|\|/g,
    /\?\s*[^:]+\s*:/g, // ternary
];
function computeFileComplexity(filePath) {
    let content;
    try {
        content = fs.readFileSync(filePath, "utf-8");
    }
    catch {
        return 0;
    }
    let complexity = 1; // base complexity
    for (const pattern of COMPLEXITY_KEYWORDS) {
        const matches = content.match(pattern);
        if (matches) {
            complexity += matches.length;
        }
    }
    return complexity;
}
function extractFunctions(content) {
    const lines = content.split("\n");
    const functions = [];
    // Match function declarations, methods, arrow functions
    const funcPatterns = [
        /(?:function\s+)(\w+)/,
        /(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s*)?\(/,
        /(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s*)?\w*\s*=>/,
        /(?:public|private|protected|static|async)*\s*(\w+)\s*\([^)]*\)\s*(?::\s*\w+)?\s*\{/,
        /def\s+(\w+)\s*\(/,
        /fn\s+(\w+)\s*\(/,
        /func\s+(\w+)\s*\(/,
    ];
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        for (const pattern of funcPatterns) {
            const match = line.match(pattern);
            if (match && match[1] && !["if", "else", "for", "while", "switch", "catch", "return", "new", "class"].includes(match[1])) {
                // Find function body (simplified: count braces or indentation)
                let braceCount = 0;
                let started = false;
                let funcBody = "";
                for (let j = i; j < lines.length && j < i + 200; j++) {
                    funcBody += lines[j] + "\n";
                    for (const ch of lines[j]) {
                        if (ch === "{") {
                            braceCount++;
                            started = true;
                        }
                        if (ch === "}")
                            braceCount--;
                    }
                    if (started && braceCount <= 0)
                        break;
                }
                let complexity = 1;
                for (const cp of COMPLEXITY_KEYWORDS) {
                    const m = funcBody.match(cp);
                    if (m)
                        complexity += m.length;
                }
                functions.push({ name: match[1], complexity, line: i + 1 });
                break;
            }
        }
    }
    return functions;
}
function analyzeComplexity(dir, excludes) {
    const files = (0, scanner_1.scanDirectory)(dir, excludes);
    const results = [];
    const codeFiles = files.filter(f => f.language && [
        "TypeScript", "JavaScript", "Python", "Java", "C", "C++", "C#",
        "Go", "Rust", "Ruby", "PHP", "Swift", "Kotlin", "Scala", "Dart",
    ].includes(f.language.name));
    for (const file of codeFiles) {
        const complexity = computeFileComplexity(file.filePath);
        let content;
        try {
            content = fs.readFileSync(file.filePath, "utf-8");
        }
        catch {
            continue;
        }
        const functions = extractFunctions(content);
        results.push({
            filePath: file.filePath,
            relativePath: file.relativePath,
            language: file.language.name,
            complexity,
            functions: functions.sort((a, b) => b.complexity - a.complexity).slice(0, 10),
        });
    }
    return results.sort((a, b) => b.complexity - a.complexity);
}
function complexityColor(c) {
    if (c <= 5)
        return chalk_1.default.green(c.toString());
    if (c <= 10)
        return chalk_1.default.yellow(c.toString());
    if (c <= 20)
        return chalk_1.default.hex("#FFA500")(c.toString());
    return chalk_1.default.red.bold(c.toString());
}
function printComplexity(results, limit = 20) {
    console.log();
    console.log(chalk_1.default.bold.white("  Cyclomatic Complexity Analysis"));
    console.log(chalk_1.default.gray("  " + "\u2500".repeat(50)));
    console.log();
    const top = results.slice(0, limit);
    if (top.length === 0) {
        console.log(chalk_1.default.yellow("  No source files found to analyze."));
        return;
    }
    const table = new cli_table3_1.default({
        head: [
            chalk_1.default.gray("File"),
            chalk_1.default.gray("Language"),
            chalk_1.default.gray("Complexity"),
            chalk_1.default.gray("Top Function"),
            chalk_1.default.gray("Fn Complexity"),
        ],
        style: { head: [], border: ["gray"] },
        colAligns: ["left", "left", "right", "left", "right"],
        colWidths: [40, 14, 12, 25, 15],
        wordWrap: true,
    });
    for (const file of top) {
        const topFn = file.functions[0];
        table.push([
            file.relativePath,
            file.language,
            complexityColor(file.complexity),
            topFn ? `${topFn.name}:${topFn.line}` : chalk_1.default.gray("-"),
            topFn ? complexityColor(topFn.complexity) : chalk_1.default.gray("-"),
        ]);
    }
    console.log(table.toString());
    console.log();
    console.log(chalk_1.default.gray(`  Showing top ${top.length} of ${results.length} files`));
    const avgComplexity = results.reduce((sum, r) => sum + r.complexity, 0) / results.length;
    console.log(`  ${chalk_1.default.gray("Average complexity:")} ${complexityColor(Math.round(avgComplexity))}`);
    console.log();
}
//# sourceMappingURL=complexity.js.map