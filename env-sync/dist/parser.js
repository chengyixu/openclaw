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
exports.parseEnvFile = parseEnvFile;
exports.parseEnvString = parseEnvString;
exports.findEnvFiles = findEnvFiles;
exports.generateExample = generateExample;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
/**
 * Parse a .env file into structured entries.
 * Handles:
 *  - KEY=VALUE
 *  - KEY="VALUE" / KEY='VALUE'
 *  - # comments (leading and inline)
 *  - Empty lines
 *  - export KEY=VALUE
 */
function parseEnvFile(filePath) {
    const absolutePath = path.resolve(filePath);
    if (!fs.existsSync(absolutePath)) {
        throw new Error(`File not found: ${absolutePath}`);
    }
    const content = fs.readFileSync(absolutePath, 'utf-8');
    return parseEnvString(content, absolutePath);
}
function parseEnvString(content, filePath = '<string>') {
    const lines = content.split(/\r?\n/);
    const entries = [];
    const leadingComments = [];
    for (let i = 0; i < lines.length; i++) {
        const rawLine = lines[i];
        const trimmed = rawLine.trim();
        // Skip empty lines
        if (trimmed === '') {
            // Reset leading comments on blank line boundary
            if (leadingComments.length > 0) {
                leadingComments.length = 0;
            }
            continue;
        }
        // Comment line
        if (trimmed.startsWith('#')) {
            leadingComments.push(trimmed);
            continue;
        }
        // Parse KEY=VALUE
        const match = trimmed.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)=(.*)/);
        if (!match) {
            continue; // skip malformed lines
        }
        const key = match[1];
        let rawValue = match[2];
        let comment;
        // Handle quoted values
        if (rawValue.startsWith('"')) {
            const endQuote = rawValue.indexOf('"', 1);
            if (endQuote !== -1) {
                const afterQuote = rawValue.slice(endQuote + 1).trim();
                if (afterQuote.startsWith('#')) {
                    comment = afterQuote;
                }
                rawValue = rawValue.slice(1, endQuote);
            }
            else {
                rawValue = rawValue.slice(1);
            }
        }
        else if (rawValue.startsWith("'")) {
            const endQuote = rawValue.indexOf("'", 1);
            if (endQuote !== -1) {
                const afterQuote = rawValue.slice(endQuote + 1).trim();
                if (afterQuote.startsWith('#')) {
                    comment = afterQuote;
                }
                rawValue = rawValue.slice(1, endQuote);
            }
            else {
                rawValue = rawValue.slice(1);
            }
        }
        else {
            // Unquoted: split on first # for inline comment
            const hashIndex = rawValue.indexOf(' #');
            if (hashIndex !== -1) {
                comment = rawValue.slice(hashIndex + 1).trim();
                rawValue = rawValue.slice(0, hashIndex).trim();
            }
        }
        entries.push({
            key,
            value: rawValue,
            comment,
            leadingComments: [...leadingComments],
            line: i + 1,
        });
        leadingComments.length = 0;
    }
    const map = new Map();
    for (const entry of entries) {
        map.set(entry.key, entry);
    }
    return { entries, filePath, map };
}
/**
 * Find all .env* files in a directory.
 */
function findEnvFiles(dir) {
    const absoluteDir = path.resolve(dir);
    if (!fs.existsSync(absoluteDir)) {
        throw new Error(`Directory not found: ${absoluteDir}`);
    }
    const files = fs.readdirSync(absoluteDir);
    const envFiles = files.filter(f => {
        return /^\.env(\..+)?$/.test(f);
    });
    return envFiles.map(f => path.join(absoluteDir, f)).sort();
}
/**
 * Generate .env.example content from an EnvFile (strip values, keep keys + comments).
 */
function generateExample(envFile) {
    const lines = [];
    for (const entry of envFile.entries) {
        // Add leading comments
        for (const c of entry.leadingComments) {
            lines.push(c);
        }
        let line = `${entry.key}=`;
        if (entry.comment) {
            line += ` ${entry.comment}`;
        }
        lines.push(line);
    }
    return lines.join('\n') + '\n';
}
//# sourceMappingURL=parser.js.map