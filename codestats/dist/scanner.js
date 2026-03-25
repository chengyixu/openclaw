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
exports.scanDirectory = scanDirectory;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const languages_1 = require("./languages");
const DEFAULT_EXCLUDES = [
    "node_modules",
    ".git",
    "dist",
    "build",
    ".next",
    "__pycache__",
    ".venv",
    "venv",
    "vendor",
    "target",
    ".idea",
    ".vscode",
    "coverage",
    ".nyc_output",
    ".cache",
    ".turbo",
    ".parcel-cache",
];
const BINARY_EXTENSIONS = new Set([
    ".png", ".jpg", ".jpeg", ".gif", ".bmp", ".ico", ".svg",
    ".woff", ".woff2", ".ttf", ".eot", ".otf",
    ".zip", ".tar", ".gz", ".bz2", ".7z", ".rar",
    ".pdf", ".doc", ".docx", ".xls", ".xlsx",
    ".exe", ".dll", ".so", ".dylib", ".o",
    ".mp3", ".mp4", ".avi", ".mov", ".wav",
    ".pyc", ".class", ".jar",
    ".lock",
]);
function isBinary(filePath) {
    const ext = path.extname(filePath).toLowerCase();
    return BINARY_EXTENSIONS.has(ext);
}
function countLines(content, lang) {
    const rawLines = content.split("\n");
    const lines = rawLines.length;
    let blankLines = 0;
    let commentLines = 0;
    let codeLines = 0;
    let inBlockComment = false;
    for (const line of rawLines) {
        const trimmed = line.trim();
        if (trimmed === "") {
            blankLines++;
            continue;
        }
        if (!lang) {
            codeLines++;
            continue;
        }
        if (inBlockComment) {
            commentLines++;
            if (lang.blockCommentEnd && trimmed.includes(lang.blockCommentEnd)) {
                inBlockComment = false;
            }
            continue;
        }
        if (lang.blockCommentStart && trimmed.startsWith(lang.blockCommentStart)) {
            commentLines++;
            if (lang.blockCommentEnd && !trimmed.includes(lang.blockCommentEnd)) {
                inBlockComment = true;
            }
            continue;
        }
        if (lang.lineComment && trimmed.startsWith(lang.lineComment)) {
            commentLines++;
            continue;
        }
        codeLines++;
    }
    return { lines, codeLines, blankLines, commentLines };
}
function scanDirectory(dir, excludePatterns = []) {
    const allExcludes = [...DEFAULT_EXCLUDES, ...excludePatterns];
    const results = [];
    const baseDir = path.resolve(dir);
    function walk(currentDir) {
        let entries;
        try {
            entries = fs.readdirSync(currentDir, { withFileTypes: true });
        }
        catch {
            return;
        }
        for (const entry of entries) {
            const fullPath = path.join(currentDir, entry.name);
            if (allExcludes.some(ex => entry.name === ex || entry.name.match(new RegExp(`^${ex.replace(/\*/g, ".*")}$`)))) {
                continue;
            }
            if (entry.isDirectory()) {
                walk(fullPath);
            }
            else if (entry.isFile()) {
                if (isBinary(fullPath))
                    continue;
                const ext = path.extname(fullPath);
                const lang = (0, languages_1.getLanguageByExtension)(ext);
                const relativePath = path.relative(baseDir, fullPath);
                let content;
                try {
                    content = fs.readFileSync(fullPath, "utf-8");
                }
                catch {
                    continue;
                }
                const stat = fs.statSync(fullPath);
                const { lines, codeLines, blankLines, commentLines } = countLines(content, lang);
                results.push({
                    filePath: fullPath,
                    relativePath,
                    extension: ext,
                    language: lang,
                    size: stat.size,
                    lines,
                    codeLines,
                    blankLines,
                    commentLines,
                });
            }
        }
    }
    walk(baseDir);
    return results;
}
//# sourceMappingURL=scanner.js.map