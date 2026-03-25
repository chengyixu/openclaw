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
const fs = __importStar(require("fs"));
const types_1 = require("./types");
const validator_1 = require("./validator");
function lintFile(filePath, config = {}) {
    const cfg = { ...types_1.DEFAULT_LINT_CONFIG, ...config };
    const issues = [];
    // First validate syntax
    const validation = (0, validator_1.validateFile)(filePath);
    if (!validation.valid) {
        return {
            file: filePath,
            issues: validation.errors,
            passed: false,
        };
    }
    const content = fs.readFileSync(filePath, 'utf-8');
    const lines = content.split('\n');
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const lineNum = i + 1;
        // Check trailing spaces
        if (cfg.noTrailingSpaces && /\s+$/.test(line) && line.trim().length > 0) {
            issues.push({
                file: filePath,
                line: lineNum,
                column: line.trimEnd().length + 1,
                severity: 'warning',
                rule: 'no-trailing-spaces',
                message: 'Trailing spaces found',
            });
        }
        // Check max line length
        if (line.length > cfg.maxLineLength) {
            issues.push({
                file: filePath,
                line: lineNum,
                column: cfg.maxLineLength + 1,
                severity: 'warning',
                rule: 'max-line-length',
                message: `Line exceeds maximum length of ${cfg.maxLineLength} characters (found ${line.length})`,
            });
        }
        // Check indentation (only for non-empty, non-comment lines that start with spaces)
        if (line.length > 0 && line[0] === ' ') {
            const indent = line.match(/^( +)/)[1].length;
            // Skip lines that are continuation of multi-line strings
            const trimmed = line.trim();
            if (trimmed.length > 0 && !trimmed.startsWith('#') && !trimmed.startsWith('- ') && indent % cfg.indentation !== 0) {
                issues.push({
                    file: filePath,
                    line: lineNum,
                    column: 1,
                    severity: 'warning',
                    rule: 'indentation',
                    message: `Incorrect indentation: expected multiple of ${cfg.indentation} spaces, found ${indent}`,
                });
            }
        }
        // Check for tabs
        if (line.includes('\t')) {
            issues.push({
                file: filePath,
                line: lineNum,
                column: line.indexOf('\t') + 1,
                severity: 'warning',
                rule: 'no-tabs',
                message: 'Tab character found; use spaces for indentation',
            });
        }
        // Check for multiple consecutive empty lines
        if (i > 0 && line.trim() === '' && lines[i - 1].trim() === '') {
            issues.push({
                file: filePath,
                line: lineNum,
                column: 1,
                severity: 'warning',
                rule: 'no-multiple-empty-lines',
                message: 'Multiple consecutive empty lines',
            });
        }
        // Check colons in mappings (space after colon)
        const colonMatch = line.match(/^[^#]*\S:(\S)/);
        if (colonMatch && !line.trim().startsWith('#') && !line.includes('://')) {
            issues.push({
                file: filePath,
                line: lineNum,
                column: line.indexOf(colonMatch[0]) + colonMatch[0].length,
                severity: 'warning',
                rule: 'colon-spacing',
                message: 'Missing space after colon in mapping',
            });
        }
    }
    // Check newline at end of file
    if (cfg.requireNewlineAtEnd && content.length > 0 && !content.endsWith('\n')) {
        issues.push({
            file: filePath,
            line: lines.length,
            column: lines[lines.length - 1].length + 1,
            severity: 'warning',
            rule: 'newline-at-end',
            message: 'File does not end with a newline',
        });
    }
    // Check document start marker
    if (content.length > 0 && !content.startsWith('---') && !content.startsWith('%')) {
        issues.push({
            file: filePath,
            line: 1,
            column: 1,
            severity: 'warning',
            rule: 'document-start',
            message: 'Missing document start marker (---)',
        });
    }
    return {
        file: filePath,
        issues,
        passed: issues.filter(i => i.severity === 'error').length === 0,
    };
}
//# sourceMappingURL=linter.js.map