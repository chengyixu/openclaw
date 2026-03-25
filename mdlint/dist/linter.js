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
Object.defineProperty(exports, "__esModule", { value: true });
exports.lintFile = lintFile;
exports.fixFile = fixFile;
exports.scoreFile = scoreFile;
exports.findMarkdownFiles = findMarkdownFiles;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const rules_1 = require("./rules");
function lintFile(filePath, config) {
    const content = fs.readFileSync(filePath, "utf-8");
    const lines = content.split("\n");
    const issues = [];
    for (const rule of rules_1.ALL_RULES) {
        const ruleConfig = config.rules[rule.name];
        if (!ruleConfig || !ruleConfig.enabled)
            continue;
        const ruleIssues = rule.check(lines, ruleConfig);
        issues.push(...ruleIssues);
    }
    // Sort by line number
    issues.sort((a, b) => a.line - b.line || a.column - b.column);
    return {
        file: filePath,
        issues,
    };
}
function fixFile(filePath, config) {
    let content = fs.readFileSync(filePath, "utf-8");
    const originalIssues = lintFile(filePath, config);
    let fixedCount = 0;
    for (const rule of rules_1.ALL_RULES) {
        const ruleConfig = config.rules[rule.name];
        if (!ruleConfig || !ruleConfig.enabled)
            continue;
        const before = content;
        content = rule.fix(content, ruleConfig);
        if (content !== before) {
            fixedCount++;
        }
    }
    if (fixedCount > 0) {
        fs.writeFileSync(filePath, content, "utf-8");
    }
    // Re-lint to find remaining issues
    const remaining = lintFile(filePath, config);
    const totalFixed = originalIssues.issues.filter((i) => i.fixable).length;
    return {
        file: filePath,
        issues: remaining.issues,
        fixed: totalFixed,
    };
}
function scoreFile(filePath, config) {
    const result = lintFile(filePath, config);
    const content = fs.readFileSync(filePath, "utf-8");
    const lineCount = content.split("\n").length;
    if (lineCount === 0)
        return 100;
    // Base score of 100, deduct points per issue
    const errorDeduction = 5;
    const warningDeduction = 2;
    let deductions = 0;
    for (const issue of result.issues) {
        if (issue.severity === "error") {
            deductions += errorDeduction;
        }
        else {
            deductions += warningDeduction;
        }
    }
    // Scale deductions by file size to keep scores meaningful
    const scaleFactor = Math.max(1, lineCount / 50);
    const scaledDeductions = deductions / scaleFactor;
    return Math.max(0, Math.round(100 - scaledDeductions));
}
function findMarkdownFiles(target) {
    const stat = fs.statSync(target);
    if (stat.isFile()) {
        if (target.endsWith(".md")) {
            return [target];
        }
        return [];
    }
    if (stat.isDirectory()) {
        const files = [];
        walkDir(target, files);
        return files.sort();
    }
    return [];
}
function walkDir(dir, result) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.name.startsWith(".") || entry.name === "node_modules") {
            continue;
        }
        if (entry.isDirectory()) {
            walkDir(fullPath, result);
        }
        else if (entry.isFile() && entry.name.endsWith(".md")) {
            result.push(fullPath);
        }
    }
}
//# sourceMappingURL=linter.js.map