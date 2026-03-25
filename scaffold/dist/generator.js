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
exports.substituteVariables = substituteVariables;
exports.generateProject = generateProject;
exports.readDirectoryAsTemplate = readDirectoryAsTemplate;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
/**
 * Replace all {{variable}} placeholders in content with their values
 */
function substituteVariables(content, variables) {
    let result = content;
    for (const [key, value] of Object.entries(variables)) {
        const regex = new RegExp(`\\{\\{${key}\\}\\}`, 'g');
        result = result.replace(regex, value);
    }
    return result;
}
/**
 * Generate a project from template files with variable substitution
 */
function generateProject(targetDir, files, variables) {
    const createdFiles = [];
    for (const file of files) {
        const filePath = path.join(targetDir, file.path);
        const fileDir = path.dirname(filePath);
        // Ensure directory exists
        if (!fs.existsSync(fileDir)) {
            fs.mkdirSync(fileDir, { recursive: true });
        }
        // Substitute variables and write file
        const content = substituteVariables(file.content, variables);
        fs.writeFileSync(filePath, content, 'utf-8');
        createdFiles.push(file.path);
    }
    return createdFiles;
}
/**
 * Read a directory recursively and return template files
 */
function readDirectoryAsTemplate(dir, basePath = '') {
    const files = [];
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
        const relativePath = basePath ? path.join(basePath, entry.name) : entry.name;
        if (entry.name === 'node_modules' || entry.name === '.git') {
            continue;
        }
        if (entry.isDirectory()) {
            files.push(...readDirectoryAsTemplate(path.join(dir, entry.name), relativePath));
        }
        else {
            try {
                const content = fs.readFileSync(path.join(dir, entry.name), 'utf-8');
                files.push({ path: relativePath, content });
            }
            catch {
                // Skip binary files
            }
        }
    }
    return files;
}
//# sourceMappingURL=generator.js.map