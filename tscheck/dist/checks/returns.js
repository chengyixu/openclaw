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
exports.checkMissingReturnTypes = checkMissingReturnTypes;
const ts = __importStar(require("typescript"));
const utils_1 = require("../utils");
function checkMissingReturnTypes(program, cwd) {
    const issues = [];
    const sourceFiles = (0, utils_1.getProjectSourceFiles)(program);
    let totalFunctions = 0;
    let missingReturnTypes = 0;
    for (const sf of sourceFiles) {
        const relPath = (0, utils_1.getRelativePath)(sf.fileName, cwd);
        ts.forEachChild(sf, function visit(node) {
            let funcName = "<anonymous>";
            let hasReturnType = false;
            let isFunction = false;
            // Function declarations
            if (ts.isFunctionDeclaration(node)) {
                isFunction = true;
                funcName = node.name?.text || "<anonymous>";
                hasReturnType = !!node.type;
            }
            // Method declarations
            if (ts.isMethodDeclaration(node)) {
                isFunction = true;
                funcName = ts.isIdentifier(node.name) ? node.name.text : "<computed>";
                hasReturnType = !!node.type;
            }
            // Arrow functions and function expressions (only exported or top-level)
            if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) {
                // Only check if it's assigned to a variable (meaningful)
                const parent = node.parent;
                if (parent && ts.isVariableDeclaration(parent)) {
                    isFunction = true;
                    funcName = ts.isIdentifier(parent.name) ? parent.name.text : "<destructured>";
                    hasReturnType = !!node.type;
                }
                else if (parent && ts.isPropertyAssignment(parent)) {
                    isFunction = true;
                    funcName = ts.isIdentifier(parent.name) ? parent.name.text : "<computed>";
                    hasReturnType = !!node.type;
                }
            }
            // Getters and setters
            if (ts.isGetAccessorDeclaration(node)) {
                isFunction = true;
                funcName = `get ${ts.isIdentifier(node.name) ? node.name.text : "<computed>"}`;
                hasReturnType = !!node.type;
            }
            if (isFunction) {
                totalFunctions++;
                if (!hasReturnType) {
                    missingReturnTypes++;
                    try {
                        const { line, character } = sf.getLineAndCharacterOfPosition(node.getStart());
                        issues.push({
                            file: relPath,
                            line: line + 1,
                            column: character + 1,
                            message: `Function "${funcName}" is missing an explicit return type`,
                            severity: "warning",
                        });
                    }
                    catch {
                        issues.push({
                            file: relPath,
                            line: 1,
                            column: 1,
                            message: `Function "${funcName}" is missing an explicit return type`,
                            severity: "warning",
                        });
                    }
                }
            }
            ts.forEachChild(node, visit);
        });
    }
    const coveredPercent = totalFunctions > 0
        ? ((totalFunctions - missingReturnTypes) / totalFunctions) * 100
        : 100;
    const score = Math.round(coveredPercent);
    return {
        name: "return-types",
        score: Math.min(100, Math.max(0, score)),
        issues,
        summary: `${missingReturnTypes} of ${totalFunctions} functions missing explicit return types (${coveredPercent.toFixed(1)}% covered)`,
    };
}
//# sourceMappingURL=returns.js.map