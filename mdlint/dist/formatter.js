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
exports.formatResults = formatResults;
exports.formatScore = formatScore;
const path = __importStar(require("path"));
const COLORS = {
    reset: "\x1b[0m",
    red: "\x1b[31m",
    yellow: "\x1b[33m",
    green: "\x1b[32m",
    cyan: "\x1b[36m",
    dim: "\x1b[2m",
    bold: "\x1b[1m",
    white: "\x1b[37m",
};
function formatResults(results, json) {
    if (json) {
        return JSON.stringify(results, null, 2);
    }
    const lines = [];
    let totalErrors = 0;
    let totalWarnings = 0;
    for (const result of results) {
        if (result.issues.length === 0 && result.fixed === undefined)
            continue;
        const relativePath = path.relative(process.cwd(), result.file);
        lines.push("");
        lines.push(`${COLORS.bold}${COLORS.cyan}${relativePath}${COLORS.reset}`);
        if (result.fixed !== undefined && result.fixed > 0) {
            lines.push(`  ${COLORS.green}Fixed ${result.fixed} issue(s)${COLORS.reset}`);
        }
        for (const issue of result.issues) {
            const severity = issue.severity === "error"
                ? `${COLORS.red}error${COLORS.reset}`
                : `${COLORS.yellow}warning${COLORS.reset}`;
            const location = `${COLORS.dim}${issue.line}:${issue.column}${COLORS.reset}`;
            const rule = `${COLORS.dim}${issue.rule}${COLORS.reset}`;
            lines.push(`  ${location}  ${severity}  ${issue.message}  ${rule}`);
            if (issue.severity === "error")
                totalErrors++;
            else
                totalWarnings++;
        }
    }
    if (totalErrors > 0 || totalWarnings > 0) {
        lines.push("");
        const parts = [];
        if (totalErrors > 0) {
            parts.push(`${COLORS.red}${totalErrors} error(s)${COLORS.reset}`);
        }
        if (totalWarnings > 0) {
            parts.push(`${COLORS.yellow}${totalWarnings} warning(s)${COLORS.reset}`);
        }
        lines.push(`  ${parts.join(", ")} found`);
    }
    else if (results.length > 0) {
        lines.push("");
        lines.push(`  ${COLORS.green}All files passed!${COLORS.reset}`);
    }
    lines.push("");
    return lines.join("\n");
}
function formatScore(file, score, json) {
    if (json) {
        return JSON.stringify({ file, score }, null, 2);
    }
    const relativePath = path.relative(process.cwd(), file);
    let color;
    if (score >= 90)
        color = COLORS.green;
    else if (score >= 70)
        color = COLORS.yellow;
    else
        color = COLORS.red;
    const bar = generateBar(score);
    return `\n${COLORS.bold}${COLORS.cyan}${relativePath}${COLORS.reset}\n  Score: ${color}${score}/100${COLORS.reset}  ${bar}\n`;
}
function generateBar(score) {
    const width = 20;
    const filled = Math.round((score / 100) * width);
    const empty = width - filled;
    let color;
    if (score >= 90)
        color = COLORS.green;
    else if (score >= 70)
        color = COLORS.yellow;
    else
        color = COLORS.red;
    return `${color}${"█".repeat(filled)}${COLORS.dim}${"░".repeat(empty)}${COLORS.reset}`;
}
//# sourceMappingURL=formatter.js.map