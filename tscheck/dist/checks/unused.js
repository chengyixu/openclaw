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
exports.checkUnusedExports = checkUnusedExports;
const ts = __importStar(require("typescript"));
const utils_1 = require("../utils");
function checkUnusedExports(program, cwd) {
    const issues = [];
    const sourceFiles = (0, utils_1.getProjectSourceFiles)(program);
    const checker = program.getTypeChecker();
    // Phase 1: Collect all exports
    const allExports = [];
    const exportNames = new Map(); // name -> locations
    for (const sf of sourceFiles) {
        const symbol = checker.getSymbolAtLocation(sf);
        if (!symbol)
            continue;
        const exports = checker.getExportsOfModule(symbol);
        for (const exp of exports) {
            const declarations = exp.getDeclarations();
            if (!declarations || declarations.length === 0)
                continue;
            const decl = declarations[0];
            const declFile = decl.getSourceFile();
            const { line, character } = declFile.getLineAndCharacterOfPosition(decl.getStart());
            const info = {
                name: exp.getName(),
                file: declFile.fileName,
                line: line + 1,
                column: character + 1,
            };
            allExports.push(info);
            const key = exp.getName();
            if (!exportNames.has(key))
                exportNames.set(key, []);
            exportNames.get(key).push(info);
        }
    }
    // Phase 2: Collect all imports/references across files
    const importedNames = new Set();
    const importedFromFiles = new Map(); // file -> imported names
    for (const sf of sourceFiles) {
        ts.forEachChild(sf, function visit(node) {
            // Import declarations
            if (ts.isImportDeclaration(node)) {
                const importClause = node.importClause;
                if (importClause) {
                    // Default import
                    if (importClause.name) {
                        importedNames.add("default");
                        importedNames.add(importClause.name.text);
                    }
                    // Named imports
                    const namedBindings = importClause.namedBindings;
                    if (namedBindings) {
                        if (ts.isNamedImports(namedBindings)) {
                            for (const spec of namedBindings.elements) {
                                const name = spec.propertyName?.text || spec.name.text;
                                importedNames.add(name);
                                // Track which file this import comes from
                                const moduleSpec = node.moduleSpecifier;
                                if (ts.isStringLiteral(moduleSpec)) {
                                    const key = moduleSpec.text;
                                    if (!importedFromFiles.has(key))
                                        importedFromFiles.set(key, new Set());
                                    importedFromFiles.get(key).add(name);
                                }
                            }
                        }
                        else if (ts.isNamespaceImport(namedBindings)) {
                            // namespace import — mark everything as used from that module
                            importedNames.add("*");
                        }
                    }
                }
            }
            // Re-exports
            if (ts.isExportDeclaration(node)) {
                const exportClause = node.exportClause;
                if (exportClause && ts.isNamedExports(exportClause)) {
                    for (const spec of exportClause.elements) {
                        const name = spec.propertyName?.text || spec.name.text;
                        importedNames.add(name);
                    }
                }
                if (!exportClause) {
                    // export * from '...' — everything used
                    importedNames.add("*");
                }
            }
            ts.forEachChild(node, visit);
        });
    }
    // If namespace import detected, we can't determine what's unused
    if (importedNames.has("*")) {
        return {
            name: "unused-exports",
            score: 100,
            issues: [],
            summary: "Namespace imports detected — cannot accurately determine unused exports",
        };
    }
    // Phase 3: Find exports not imported anywhere
    const unusedExports = [];
    for (const exp of allExports) {
        // Skip index files (barrel exports) — they are entry points
        if (exp.file.endsWith("index.ts") || exp.file.endsWith("index.tsx"))
            continue;
        // Skip if name is imported somewhere
        if (importedNames.has(exp.name))
            continue;
        unusedExports.push(exp);
    }
    for (const exp of unusedExports) {
        issues.push({
            file: (0, utils_1.getRelativePath)(exp.file, cwd),
            line: exp.line,
            column: exp.column,
            message: `Export "${exp.name}" appears to be unused across the project`,
            severity: "warning",
        });
    }
    const total = allExports.length;
    const unused = unusedExports.length;
    const usedPercent = total > 0 ? ((total - unused) / total) * 100 : 100;
    const score = Math.round(Math.min(100, usedPercent));
    return {
        name: "unused-exports",
        score,
        issues,
        summary: `${unused} of ${total} exports appear unused (${Math.round(usedPercent)}% utilization)`,
    };
}
//# sourceMappingURL=unused.js.map