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
exports.checkTypeCoverage = checkTypeCoverage;
const ts = __importStar(require("typescript"));
const utils_1 = require("../utils");
function checkTypeCoverage(program, cwd) {
    const issues = [];
    const sourceFiles = (0, utils_1.getProjectSourceFiles)(program);
    const checker = program.getTypeChecker();
    let totalNodes = 0;
    let typedNodes = 0;
    let implicitAnyNodes = 0;
    const fileCoverage = new Map();
    for (const sf of sourceFiles) {
        const relPath = (0, utils_1.getRelativePath)(sf.fileName, cwd);
        let fileTotal = 0;
        let fileTyped = 0;
        ts.forEachChild(sf, function visit(node) {
            // Check identifiers and expressions that should have types
            if (ts.isIdentifier(node) ||
                ts.isPropertyAccessExpression(node) ||
                ts.isCallExpression(node) ||
                ts.isVariableDeclaration(node) ||
                ts.isParameter(node) ||
                ts.isPropertyDeclaration(node)) {
                totalNodes++;
                fileTotal++;
                try {
                    const type = checker.getTypeAtLocation(node);
                    const typeStr = checker.typeToString(type);
                    if (typeStr === "any") {
                        implicitAnyNodes++;
                        // Only report first few per file to avoid spam
                        if (issues.filter((i) => i.file === relPath).length < 5) {
                            try {
                                const { line, character } = sf.getLineAndCharacterOfPosition(node.getStart());
                                issues.push({
                                    file: relPath,
                                    line: line + 1,
                                    column: character + 1,
                                    message: `Inferred type is 'any'`,
                                    severity: "warning",
                                });
                            }
                            catch {
                                // skip if position can't be resolved
                            }
                        }
                    }
                    else {
                        typedNodes++;
                        fileTyped++;
                    }
                }
                catch {
                    // If we can't resolve the type, count as untyped
                }
            }
            ts.forEachChild(node, visit);
        });
        if (fileTotal > 0) {
            fileCoverage.set(relPath, { total: fileTotal, typed: fileTyped });
        }
    }
    const coverage = totalNodes > 0 ? (typedNodes / totalNodes) * 100 : 100;
    const score = Math.round(coverage);
    // Report files with lowest coverage
    const lowCoverageFiles = [...fileCoverage.entries()]
        .map(([file, data]) => ({
        file,
        coverage: data.total > 0 ? (data.typed / data.total) * 100 : 100,
    }))
        .filter((f) => f.coverage < 80)
        .sort((a, b) => a.coverage - b.coverage)
        .slice(0, 10);
    for (const lcf of lowCoverageFiles) {
        issues.push({
            file: lcf.file,
            line: 1,
            column: 1,
            message: `File type coverage: ${lcf.coverage.toFixed(1)}%`,
            severity: lcf.coverage < 50 ? "error" : "warning",
        });
    }
    return {
        name: "type-coverage",
        score: Math.min(100, Math.max(0, score)),
        issues,
        summary: `Type coverage: ${coverage.toFixed(1)}% (${typedNodes}/${totalNodes} expressions typed, ${implicitAnyNodes} implicit any)`,
    };
}
//# sourceMappingURL=coverage.js.map