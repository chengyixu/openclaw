"use strict";
/**
 * Input reader: handles files, URLs, stdin, and glob patterns.
 */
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
exports.isUrl = isUrl;
exports.readJsonFile = readJsonFile;
exports.readJsonUrl = readJsonUrl;
exports.readStdin = readStdin;
exports.expandGlobs = expandGlobs;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
/**
 * Check if a string is a URL.
 */
function isUrl(input) {
    return /^https?:\/\//i.test(input);
}
/**
 * Read JSON from a file path.
 */
function readJsonFile(filePath) {
    const resolved = path.resolve(filePath);
    if (!fs.existsSync(resolved)) {
        throw new Error(`File not found: ${resolved}`);
    }
    const content = fs.readFileSync(resolved, 'utf-8');
    try {
        return { source: filePath, data: JSON.parse(content) };
    }
    catch {
        throw new Error(`Invalid JSON in file: ${filePath}`);
    }
}
/**
 * Read JSON from a URL using dynamic import of node-fetch.
 */
async function readJsonUrl(url) {
    // Use native fetch if available (Node 18+), otherwise dynamic import node-fetch
    let fetchFn;
    if (typeof globalThis.fetch === 'function') {
        fetchFn = globalThis.fetch;
    }
    else {
        const mod = await Promise.resolve().then(() => __importStar(require('node-fetch')));
        fetchFn = mod.default;
    }
    const response = await fetchFn(url);
    if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText} — ${url}`);
    }
    const text = await response.text();
    try {
        return { source: url, data: JSON.parse(text) };
    }
    catch {
        throw new Error(`Invalid JSON from URL: ${url}`);
    }
}
/**
 * Read JSON from stdin (non-blocking check).
 */
async function readStdin() {
    if (process.stdin.isTTY) {
        return null;
    }
    return new Promise((resolve, reject) => {
        let data = '';
        process.stdin.setEncoding('utf-8');
        process.stdin.on('data', (chunk) => {
            data += chunk;
        });
        process.stdin.on('end', () => {
            if (!data.trim()) {
                resolve(null);
                return;
            }
            try {
                resolve({ source: 'stdin', data: JSON.parse(data) });
            }
            catch {
                reject(new Error('Invalid JSON from stdin'));
            }
        });
        process.stdin.on('error', reject);
    });
}
/**
 * Expand glob patterns in file arguments.
 * Simple implementation: the shell usually expands globs, but we handle
 * the case where it doesn't (e.g., Windows or quoted globs).
 */
function expandGlobs(patterns) {
    const results = [];
    for (const pattern of patterns) {
        if (isUrl(pattern)) {
            results.push(pattern);
            continue;
        }
        // If the pattern contains glob chars and the file doesn't exist literally
        if ((pattern.includes('*') || pattern.includes('?')) && !fs.existsSync(pattern)) {
            const dir = path.dirname(pattern);
            const base = path.basename(pattern);
            const regex = globToRegex(base);
            const resolvedDir = path.resolve(dir || '.');
            if (fs.existsSync(resolvedDir)) {
                const entries = fs.readdirSync(resolvedDir);
                const matches = entries.filter(e => regex.test(e)).sort();
                for (const match of matches) {
                    results.push(path.join(resolvedDir, match));
                }
            }
            if (results.length === 0) {
                // No matches, keep original (will error later)
                results.push(pattern);
            }
        }
        else {
            results.push(pattern);
        }
    }
    return results;
}
function globToRegex(glob) {
    const escaped = glob
        .replace(/[.+^${}()|[\]\\]/g, '\\$&')
        .replace(/\*/g, '.*')
        .replace(/\?/g, '.');
    return new RegExp(`^${escaped}$`);
}
//# sourceMappingURL=reader.js.map