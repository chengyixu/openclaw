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
exports.startWatcher = startWatcher;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const glob_1 = require("./glob");
/**
 * Recursively discover directories to watch.
 * We use fs.watch on each directory (recursive option is only reliable on macOS/Windows).
 */
function walkDirs(dir, ignore) {
    const dirs = [dir];
    try {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
            if (entry.isDirectory()) {
                const full = path.join(dir, entry.name);
                const relative = path.relative(process.cwd(), full).replace(/\\/g, '/');
                // Always ignore .git
                if (entry.name === '.git')
                    continue;
                if ((0, glob_1.matchAnyGlob)(relative, ignore) || (0, glob_1.matchAnyGlob)(entry.name, ignore))
                    continue;
                dirs.push(...walkDirs(full, ignore));
            }
        }
    }
    catch {
        // permission denied, etc.
    }
    return dirs;
}
function startWatcher(options) {
    const { patterns, ignorePatterns, debounceMs, onChange } = options;
    const watchers = [];
    let debounceTimer = null;
    let lastFile = '';
    // Default ignore patterns
    const defaultIgnore = ['node_modules', '.git', 'dist', '.next', '.cache', 'coverage'];
    const allIgnore = [...new Set([...defaultIgnore, ...ignorePatterns])];
    const handleChange = (dir) => (_event, filename) => {
        if (!filename)
            return;
        const fullPath = path.join(dir, filename);
        const relativePath = path.relative(process.cwd(), fullPath).replace(/\\/g, '/');
        // Check ignore patterns
        if ((0, glob_1.matchAnyGlob)(relativePath, allIgnore))
            return;
        if ((0, glob_1.matchAnyGlob)(filename, allIgnore))
            return;
        // Check if file matches any watch pattern
        if (!(0, glob_1.matchAnyGlob)(relativePath, patterns))
            return;
        // Debounce
        lastFile = relativePath;
        if (debounceTimer)
            clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
            onChange(lastFile);
        }, debounceMs);
    };
    // Determine base directories from patterns
    const baseDirs = new Set();
    for (const pattern of patterns) {
        // Extract the static prefix before any glob characters
        const parts = pattern.split('/');
        const staticParts = [];
        for (const part of parts) {
            if (part.includes('*') || part.includes('?') || part.includes('{') || part.includes('['))
                break;
            staticParts.push(part);
        }
        const base = staticParts.length > 0 ? staticParts.join('/') : '.';
        baseDirs.add(base);
    }
    // If no specific base dirs, watch cwd
    if (baseDirs.size === 0)
        baseDirs.add('.');
    for (const baseDir of baseDirs) {
        const absBase = path.resolve(process.cwd(), baseDir);
        // Check if platform supports recursive watching (macOS and Windows do)
        const supportsRecursive = process.platform === 'darwin' || process.platform === 'win32';
        if (supportsRecursive) {
            try {
                const watcher = fs.watch(absBase, { recursive: true }, handleChange(absBase));
                watcher.on('error', () => { }); // Silently ignore errors
                watchers.push(watcher);
            }
            catch {
                // Directory doesn't exist yet, ignore
            }
        }
        else {
            // Linux: manually walk and watch each directory
            const dirs = walkDirs(absBase, allIgnore);
            for (const dir of dirs) {
                try {
                    const watcher = fs.watch(dir, handleChange(dir));
                    watcher.on('error', () => { });
                    watchers.push(watcher);
                }
                catch {
                    // ignore
                }
            }
        }
    }
    // Return cleanup function
    return () => {
        if (debounceTimer)
            clearTimeout(debounceTimer);
        for (const w of watchers) {
            w.close();
        }
    };
}
//# sourceMappingURL=watcher.js.map