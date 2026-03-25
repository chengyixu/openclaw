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
exports.hashDirectory = hashDirectory;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const hasher_1 = require("./hasher");
/**
 * Recursively collect all file paths in a directory.
 */
function walkDir(dir, baseDir) {
    const results = [];
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            // Skip hidden directories and node_modules
            if (entry.name.startsWith('.') || entry.name === 'node_modules') {
                continue;
            }
            results.push(...walkDir(fullPath, baseDir));
        }
        else if (entry.isFile()) {
            results.push(path.relative(baseDir, fullPath));
        }
    }
    return results.sort();
}
/**
 * Hash all files in a directory recursively.
 */
async function hashDirectory(dir, algorithm) {
    const absDir = path.resolve(dir);
    const files = walkDir(absDir, absDir);
    const results = [];
    for (const file of files) {
        const fullPath = path.join(absDir, file);
        const hash = await (0, hasher_1.hashFile)(fullPath, algorithm);
        results.push({ file, hash });
    }
    return results;
}
//# sourceMappingURL=directory.js.map