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
exports.watchFiles = watchFiles;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const linter_1 = require("./linter");
const formatter_1 = require("./formatter");
function watchFiles(target, config, json) {
    const resolved = path.resolve(target);
    const stat = fs.statSync(resolved);
    console.log(`\x1b[36mWatching ${resolved} for changes...\x1b[0m`);
    console.log(`\x1b[2mPress Ctrl+C to stop\x1b[0m\n`);
    if (stat.isFile()) {
        watchSingleFile(resolved, config, json);
    }
    else if (stat.isDirectory()) {
        watchDirectory(resolved, config, json);
    }
}
function watchSingleFile(filePath, config, json) {
    // Initial lint
    runLint(filePath, config, json);
    fs.watch(filePath, { persistent: true }, (eventType) => {
        if (eventType === "change") {
            console.log(`\x1b[2m--- File changed: ${path.basename(filePath)} ---\x1b[0m`);
            runLint(filePath, config, json);
        }
    });
}
function watchDirectory(dir, config, json) {
    // Initial lint of all files
    const files = (0, linter_1.findMarkdownFiles)(dir);
    for (const file of files) {
        runLint(file, config, json);
    }
    fs.watch(dir, { recursive: true, persistent: true }, (eventType, filename) => {
        if (!filename || !filename.endsWith(".md"))
            return;
        if (eventType !== "change")
            return;
        const fullPath = path.join(dir, filename);
        if (!fs.existsSync(fullPath))
            return;
        console.log(`\x1b[2m--- File changed: ${filename} ---\x1b[0m`);
        runLint(fullPath, config, json);
    });
}
function runLint(filePath, config, json) {
    try {
        const result = (0, linter_1.lintFile)(filePath, config);
        const output = (0, formatter_1.formatResults)([result], json);
        if (output.trim()) {
            console.log(output);
        }
    }
    catch (err) {
        console.error(`Error linting ${filePath}: ${err.message}`);
    }
}
//# sourceMappingURL=watcher.js.map