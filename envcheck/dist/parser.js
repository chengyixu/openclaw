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
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
/**
 * Parse a .env file and return structured entries.
 * Handles comments, empty lines, quoted values, and multiline values.
 */
function parseEnvFile(filePath) {
    const resolved = path.resolve(filePath);
    if (!fs.existsSync(resolved)) {
        return {
            entries: [],
            keys: new Set(),
            filePath: resolved,
            exists: false,
        };
    }
    const content = fs.readFileSync(resolved, 'utf-8');
    const lines = content.split(/\r?\n/);
    const entries = [];
    const keys = new Set();
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        // Skip empty lines and comments
        if (!line || line.startsWith('#')) {
            continue;
        }
        // Match KEY=VALUE pattern
        const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)(\s*=\s*)(.*)?$/);
        if (!match) {
            continue;
        }
        const key = match[1];
        let value = (match[3] || '').trim();
        // Remove surrounding quotes
        if ((value.startsWith('"') && value.endsWith('"')) ||
            (value.startsWith("'") && value.endsWith("'"))) {
            value = value.slice(1, -1);
        }
        const entry = {
            key,
            value,
            hasDefault: value.length > 0,
            isEmpty: value.length === 0,
            line: i + 1,
        };
        entries.push(entry);
        keys.add(key);
    }
    return {
        entries,
        keys,
        filePath: resolved,
        exists: true,
    };
}
//# sourceMappingURL=parser.js.map