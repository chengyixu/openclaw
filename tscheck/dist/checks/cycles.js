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
exports.checkImportCycles = checkImportCycles;
const ts = __importStar(require("typescript"));
const utils_1 = require("../utils");
function checkImportCycles(program, cwd) {
    const issues = [];
    const sourceFiles = (0, utils_1.getProjectSourceFiles)(program);
    // Build adjacency list of imports
    const graph = new Map();
    const allFiles = new Set();
    for (const sf of sourceFiles) {
        const fromFile = sf.fileName;
        allFiles.add(fromFile);
        if (!graph.has(fromFile))
            graph.set(fromFile, new Set());
        ts.forEachChild(sf, (node) => {
            if (ts.isImportDeclaration(node) &&
                ts.isStringLiteral(node.moduleSpecifier)) {
                const moduleSpec = node.moduleSpecifier.text;
                // Only check relative imports (project-internal)
                if (moduleSpec.startsWith(".")) {
                    const resolvedModule = ts.resolveModuleName(moduleSpec, fromFile, program.getCompilerOptions(), ts.sys);
                    if (resolvedModule.resolvedModule) {
                        const toFile = resolvedModule.resolvedModule.resolvedFileName;
                        if (!toFile.includes("node_modules")) {
                            graph.get(fromFile).add(toFile);
                            allFiles.add(toFile);
                        }
                    }
                }
            }
        });
    }
    // Detect cycles using DFS
    const cycles = [];
    const visited = new Set();
    const recursionStack = new Set();
    const pathStack = [];
    function dfs(node) {
        visited.add(node);
        recursionStack.add(node);
        pathStack.push(node);
        const neighbors = graph.get(node) || new Set();
        for (const neighbor of neighbors) {
            if (!visited.has(neighbor)) {
                dfs(neighbor);
            }
            else if (recursionStack.has(neighbor)) {
                // Found a cycle
                const cycleStart = pathStack.indexOf(neighbor);
                if (cycleStart !== -1) {
                    const cycle = pathStack.slice(cycleStart);
                    cycle.push(neighbor); // close the cycle
                    cycles.push(cycle);
                }
            }
        }
        pathStack.pop();
        recursionStack.delete(node);
    }
    for (const file of allFiles) {
        if (!visited.has(file)) {
            dfs(file);
        }
    }
    // Deduplicate cycles (normalize by sorting)
    const uniqueCycles = new Map();
    for (const cycle of cycles) {
        const normalized = cycle.slice(0, -1).map((f) => (0, utils_1.getRelativePath)(f, cwd));
        const key = [...normalized].sort().join(" -> ");
        if (!uniqueCycles.has(key)) {
            uniqueCycles.set(key, normalized);
        }
    }
    for (const [, cycle] of uniqueCycles) {
        const cycleStr = cycle.join(" -> ") + " -> " + cycle[0];
        issues.push({
            file: cycle[0],
            line: 1,
            column: 1,
            message: `Import cycle: ${cycleStr}`,
            severity: "error",
        });
    }
    const cycleCount = uniqueCycles.size;
    const score = Math.max(0, 100 - cycleCount * 20);
    return {
        name: "import-cycles",
        score: Math.min(100, score),
        issues,
        summary: cycleCount === 0
            ? "No import cycles detected"
            : `${cycleCount} import cycle${cycleCount !== 1 ? "s" : ""} detected`,
    };
}
//# sourceMappingURL=cycles.js.map