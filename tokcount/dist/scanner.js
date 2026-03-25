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
exports.isTextFile = isTextFile;
exports.scanDirectory = scanDirectory;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const TEXT_EXTENSIONS = new Set([
    '.txt', '.md', '.markdown', '.rst',
    '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs',
    '.py', '.rb', '.go', '.rs', '.java', '.kt', '.scala',
    '.c', '.cpp', '.cc', '.h', '.hpp',
    '.cs', '.swift', '.m', '.mm',
    '.sh', '.bash', '.zsh', '.fish',
    '.html', '.htm', '.css', '.scss', '.sass', '.less',
    '.json', '.yaml', '.yml', '.toml', '.ini', '.cfg', '.conf',
    '.xml', '.svg',
    '.sql', '.graphql', '.gql',
    '.dockerfile', '.env', '.gitignore', '.editorconfig',
    '.vue', '.svelte', '.astro',
    '.r', '.R', '.jl', '.lua', '.php', '.pl', '.pm',
    '.ex', '.exs', '.erl', '.hrl',
    '.hs', '.ml', '.mli', '.clj', '.cljs',
    '.tf', '.hcl',
    '.proto', '.thrift',
    '.csv', '.tsv', '.log',
]);
const IGNORED_DIRS = new Set([
    'node_modules', '.git', '.svn', '.hg',
    '__pycache__', '.pytest_cache', '.mypy_cache',
    'dist', 'build', 'out', '.next', '.nuxt',
    'coverage', '.coverage',
    'vendor', 'target',
    '.DS_Store',
]);
function isTextFile(filePath) {
    const ext = path.extname(filePath).toLowerCase();
    if (TEXT_EXTENSIONS.has(ext))
        return true;
    // Files without extensions (Makefile, Dockerfile, etc.)
    const basename = path.basename(filePath);
    const noExtFiles = ['Makefile', 'Dockerfile', 'Procfile', 'Gemfile', 'Rakefile', 'Vagrantfile', 'LICENSE', 'README', 'CHANGELOG'];
    if (noExtFiles.includes(basename))
        return true;
    return false;
}
function scanDirectory(dirPath) {
    const results = [];
    function walk(dir) {
        let entries;
        try {
            entries = fs.readdirSync(dir, { withFileTypes: true });
        }
        catch {
            return;
        }
        for (const entry of entries) {
            if (entry.name.startsWith('.') && IGNORED_DIRS.has(entry.name))
                continue;
            if (IGNORED_DIRS.has(entry.name))
                continue;
            const fullPath = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                walk(fullPath);
            }
            else if (entry.isFile() && isTextFile(fullPath)) {
                results.push(fullPath);
            }
        }
    }
    walk(dirPath);
    return results.sort();
}
//# sourceMappingURL=scanner.js.map