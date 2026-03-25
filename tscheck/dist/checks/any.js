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
exports.checkAnyUsage = checkAnyUsage;
const ts = __importStar(require("typescript"));
const utils_1 = require("../utils");
function safeGetStart(node, sf) {
    try {
        return node.getStart(sf);
    }
    catch {
        return null;
    }
}
function checkAnyUsage(program, cwd) {
    const issues = [];
    const sourceFiles = (0, utils_1.getProjectSourceFiles)(program);
    let totalTypeAnnotations = 0;
    let anyCount = 0;
    for (const sf of sourceFiles) {
        const text = sf.getFullText();
        ts.forEachChild(sf, function visit(node) {
            // Check type annotations
            if (ts.isTypeReferenceNode(node) || ts.isTypeNode(node)) {
                totalTypeAnnotations++;
            }
            // Explicit `any` type annotations
            if (node.kind === ts.SyntaxKind.AnyKeyword) {
                const pos = safeGetStart(node, sf);
                if (pos !== null) {
                    const { line, character } = sf.getLineAndCharacterOfPosition(pos);
                    anyCount++;
                    issues.push({
                        file: (0, utils_1.getRelativePath)(sf.fileName, cwd),
                        line: line + 1,
                        column: character + 1,
                        message: "Explicit 'any' type used",
                        severity: "warning",
                    });
                }
            }
            // Check for `// @ts-ignore` and `// @ts-nocheck`
            try {
                const triviaWidth = node.getLeadingTriviaWidth(sf);
                if (triviaWidth > 0) {
                    const start = safeGetStart(node, sf);
                    if (start !== null) {
                        const trivia = text.substring(node.getFullStart(), start);
                        if (trivia.includes("@ts-ignore") || trivia.includes("@ts-nocheck")) {
                            const { line, character } = sf.getLineAndCharacterOfPosition(node.getFullStart());
                            anyCount++;
                            issues.push({
                                file: (0, utils_1.getRelativePath)(sf.fileName, cwd),
                                line: line + 1,
                                column: character + 1,
                                message: trivia.includes("@ts-nocheck")
                                    ? "@ts-nocheck disables type checking for entire file"
                                    : "@ts-ignore suppresses type error — consider @ts-expect-error instead",
                                severity: trivia.includes("@ts-nocheck") ? "error" : "warning",
                            });
                        }
                    }
                }
            }
            catch {
                // Skip nodes where trivia access fails
            }
            ts.forEachChild(node, visit);
        });
    }
    // Score: deduct points per `any` usage, max 100
    const totalAnnotations = Math.max(totalTypeAnnotations, 1);
    const anyRatio = anyCount / totalAnnotations;
    const score = Math.round(Math.max(0, 100 - anyRatio * 500 - anyCount * 2));
    return {
        name: "any-usage",
        score: Math.min(100, Math.max(0, score)),
        issues,
        summary: `Found ${anyCount} 'any' usage${anyCount !== 1 ? "s" : ""} (including @ts-ignore/@ts-nocheck)`,
    };
}
//# sourceMappingURL=any.js.map