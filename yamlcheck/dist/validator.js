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
exports.validateFile = validateFile;
const YAML = __importStar(require("yaml"));
const fs = __importStar(require("fs"));
function validateFile(filePath) {
    const errors = [];
    if (!fs.existsSync(filePath)) {
        return {
            file: filePath,
            valid: false,
            errors: [{
                    file: filePath,
                    line: 0,
                    column: 0,
                    severity: 'error',
                    rule: 'file-exists',
                    message: `File not found: ${filePath}`,
                }],
        };
    }
    const content = fs.readFileSync(filePath, 'utf-8');
    try {
        const doc = YAML.parseDocument(content, { prettyErrors: true });
        for (const error of doc.errors) {
            const pos = error.pos ? error.pos[0] : 0;
            const lineCol = getLineCol(content, pos);
            errors.push({
                file: filePath,
                line: lineCol.line,
                column: lineCol.column,
                severity: 'error',
                rule: 'syntax',
                message: error.message,
            });
        }
        for (const warning of doc.warnings) {
            const pos = warning.pos ? warning.pos[0] : 0;
            const lineCol = getLineCol(content, pos);
            errors.push({
                file: filePath,
                line: lineCol.line,
                column: lineCol.column,
                severity: 'warning',
                rule: 'syntax-warning',
                message: warning.message,
            });
        }
    }
    catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        errors.push({
            file: filePath,
            line: 1,
            column: 1,
            severity: 'error',
            rule: 'parse',
            message: `Failed to parse YAML: ${msg}`,
        });
    }
    return {
        file: filePath,
        valid: errors.length === 0,
        errors,
    };
}
function getLineCol(content, offset) {
    let line = 1;
    let column = 1;
    for (let i = 0; i < offset && i < content.length; i++) {
        if (content[i] === '\n') {
            line++;
            column = 1;
        }
        else {
            column++;
        }
    }
    return { line, column };
}
//# sourceMappingURL=validator.js.map