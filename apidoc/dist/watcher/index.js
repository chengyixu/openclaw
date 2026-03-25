"use strict";
/**
 * Watch mode: regenerate documentation on file changes.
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
exports.startWatcher = startWatcher;
const chokidar = __importStar(require("chokidar"));
const path = __importStar(require("path"));
const fs = __importStar(require("fs"));
const parser_1 = require("../parser");
const generator_1 = require("../generator");
/**
 * Start watching a directory and regenerate docs on changes.
 */
function startWatcher(options) {
    const resolvedSource = path.resolve(options.source);
    console.log(`\n  Watching ${resolvedSource} for changes...\n`);
    // Initial generation
    regenerate(options);
    const watcher = chokidar.watch(resolvedSource, {
        ignored: /(^|[\/\\])\../, // ignore dotfiles
        persistent: true,
        ignoreInitial: true,
    });
    let debounceTimer = null;
    const handleChange = (filePath) => {
        const ext = path.extname(filePath);
        if (!['.js', '.ts', '.jsx', '.tsx', '.mjs', '.cjs'].includes(ext))
            return;
        if (debounceTimer)
            clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
            console.log(`  File changed: ${path.relative(process.cwd(), filePath)}`);
            regenerate(options);
        }, 300);
    };
    watcher
        .on('change', handleChange)
        .on('add', handleChange)
        .on('unlink', handleChange);
    // Handle graceful shutdown
    process.on('SIGINT', () => {
        console.log('\n  Stopping watcher...');
        watcher.close();
        process.exit(0);
    });
}
async function regenerate(options) {
    try {
        const endpoints = await (0, parser_1.scanDirectory)(options.source);
        const doc = (0, parser_1.buildApiDoc)(endpoints, {
            title: options.title,
            version: options.version,
            description: '',
            baseUrl: options.baseUrl,
        });
        const output = (0, generator_1.generate)(doc, options.format);
        const ext = (0, generator_1.getExtension)(options.format);
        const outPath = options.output.endsWith(ext)
            ? options.output
            : options.output + ext;
        const outDir = path.dirname(outPath);
        if (!fs.existsSync(outDir)) {
            fs.mkdirSync(outDir, { recursive: true });
        }
        fs.writeFileSync(outPath, output, 'utf-8');
        console.log(`  Generated: ${outPath} (${endpoints.length} endpoints)`);
    }
    catch (err) {
        console.error(`  Error generating docs: ${err.message}`);
    }
}
//# sourceMappingURL=index.js.map