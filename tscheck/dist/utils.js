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
exports.findTsConfig = findTsConfig;
exports.loadProgram = loadProgram;
exports.isProjectFile = isProjectFile;
exports.getRelativePath = getRelativePath;
exports.scoreToGrade = scoreToGrade;
exports.countLines = countLines;
exports.getProjectSourceFiles = getProjectSourceFiles;
exports.readTsConfigRaw = readTsConfigRaw;
const ts = __importStar(require("typescript"));
const path = __importStar(require("path"));
const fs = __importStar(require("fs"));
function findTsConfig(cwd) {
    const configPath = ts.findConfigFile(cwd, ts.sys.fileExists, "tsconfig.json");
    return configPath || null;
}
function loadProgram(cwd) {
    const configPath = findTsConfig(cwd);
    if (!configPath)
        return null;
    const configFile = ts.readConfigFile(configPath, ts.sys.readFile);
    if (configFile.error)
        return null;
    const parsed = ts.parseJsonConfigFileContent(configFile.config, ts.sys, path.dirname(configPath));
    const program = ts.createProgram({
        rootNames: parsed.fileNames,
        options: parsed.options,
    });
    return { program, configPath };
}
function isProjectFile(sourceFile) {
    const filePath = sourceFile.fileName;
    return (!filePath.includes("node_modules") &&
        !filePath.endsWith(".d.ts") &&
        (filePath.endsWith(".ts") || filePath.endsWith(".tsx")));
}
function getRelativePath(filePath, cwd) {
    return path.relative(cwd, filePath);
}
function scoreToGrade(score) {
    if (score >= 90)
        return "A";
    if (score >= 75)
        return "B";
    if (score >= 60)
        return "C";
    if (score >= 40)
        return "D";
    return "F";
}
function countLines(program, cwd) {
    let total = 0;
    for (const sf of program.getSourceFiles()) {
        if (isProjectFile(sf)) {
            total += sf.getLineAndCharacterOfPosition(sf.getEnd()).line + 1;
        }
    }
    return total;
}
function getProjectSourceFiles(program) {
    return program.getSourceFiles().filter(isProjectFile);
}
function readTsConfigRaw(configPath) {
    try {
        const content = fs.readFileSync(configPath, "utf-8");
        return JSON.parse(content);
    }
    catch {
        return null;
    }
}
//# sourceMappingURL=utils.js.map