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
exports.verify = verify;
exports.generateChecksums = generateChecksums;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const hasher_1 = require("./hasher");
const directory_1 = require("./directory");
/**
 * Detect the algorithm from hash length.
 */
function detectAlgorithm(hash) {
    switch (hash.length) {
        case 32: return 'md5';
        case 40: return 'sha1';
        case 64: return 'sha256';
        case 128: return 'sha512';
        default: return 'sha256'; // fallback
    }
}
/**
 * Parse a checksum file. Supports formats:
 *   <hash>  <filename>
 *   <hash> <filename>
 *   <algorithm>:<hash>  <filename>
 */
function parseChecksumFile(content) {
    const lines = content.split('\n').filter(l => l.trim() && !l.startsWith('#'));
    const results = [];
    for (const line of lines) {
        // Try format: algo:hash  filename
        const algoMatch = line.match(/^(\w+):([a-fA-F0-9]+)\s+(.+)$/);
        if (algoMatch) {
            const algo = algoMatch[1].toLowerCase();
            results.push({
                algo: hasher_1.SUPPORTED_ALGORITHMS.includes(algo) ? algo : 'sha256',
                hash: algoMatch[2].toLowerCase(),
                file: algoMatch[3].trim(),
            });
            continue;
        }
        // Try format: hash  filename (two spaces) or hash filename (one space)
        const stdMatch = line.match(/^([a-fA-F0-9]+)\s+(.+)$/);
        if (stdMatch) {
            const hash = stdMatch[1].toLowerCase();
            results.push({
                algo: detectAlgorithm(hash),
                hash,
                file: stdMatch[2].trim(),
            });
            continue;
        }
    }
    return results;
}
/**
 * Verify files against a checksum file.
 */
async function verify(checksumFile) {
    const content = fs.readFileSync(checksumFile, 'utf-8');
    const entries = parseChecksumFile(content);
    const baseDir = path.dirname(path.resolve(checksumFile));
    const results = [];
    for (const entry of entries) {
        const filePath = path.resolve(baseDir, entry.file);
        if (!fs.existsSync(filePath)) {
            results.push({
                file: entry.file,
                status: 'error',
                expected: entry.hash,
                error: 'FILE NOT FOUND',
            });
            continue;
        }
        try {
            const actual = await (0, hasher_1.hashFile)(filePath, entry.algo);
            results.push({
                file: entry.file,
                status: actual === entry.hash ? 'pass' : 'fail',
                expected: entry.hash,
                actual,
            });
        }
        catch (err) {
            results.push({
                file: entry.file,
                status: 'error',
                expected: entry.hash,
                error: err.message,
            });
        }
    }
    return results;
}
/**
 * Generate a checksum file for a directory.
 * Output format: <hash>  <relative-path>
 */
async function generateChecksums(dir, algo) {
    const results = await (0, directory_1.hashDirectory)(dir, algo);
    const lines = results.map(r => `${r.hash}  ${r.file}`);
    return lines.join('\n') + '\n';
}
//# sourceMappingURL=verify.js.map