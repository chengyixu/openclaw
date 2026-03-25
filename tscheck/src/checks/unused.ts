import * as ts from "typescript";
import { CheckResult, Issue } from "../types";
import { getProjectSourceFiles, getRelativePath } from "../utils";

interface ExportInfo {
  name: string;
  file: string;
  line: number;
  column: number;
}

export function checkUnusedExports(program: ts.Program, cwd: string): CheckResult {
  const issues: Issue[] = [];
  const sourceFiles = getProjectSourceFiles(program);
  const checker = program.getTypeChecker();

  // Phase 1: Collect all exports
  const allExports: ExportInfo[] = [];
  const exportNames = new Map<string, ExportInfo[]>(); // name -> locations

  for (const sf of sourceFiles) {
    const symbol = checker.getSymbolAtLocation(sf);
    if (!symbol) continue;

    const exports = checker.getExportsOfModule(symbol);
    for (const exp of exports) {
      const declarations = exp.getDeclarations();
      if (!declarations || declarations.length === 0) continue;

      const decl = declarations[0];
      const declFile = decl.getSourceFile();
      const { line, character } = declFile.getLineAndCharacterOfPosition(decl.getStart());

      const info: ExportInfo = {
        name: exp.getName(),
        file: declFile.fileName,
        line: line + 1,
        column: character + 1,
      };

      allExports.push(info);

      const key = exp.getName();
      if (!exportNames.has(key)) exportNames.set(key, []);
      exportNames.get(key)!.push(info);
    }
  }

  // Phase 2: Collect all imports/references across files
  const importedNames = new Set<string>();
  const importedFromFiles = new Map<string, Set<string>>(); // file -> imported names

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
                  if (!importedFromFiles.has(key)) importedFromFiles.set(key, new Set());
                  importedFromFiles.get(key)!.add(name);
                }
              }
            } else if (ts.isNamespaceImport(namedBindings)) {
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
  const unusedExports: ExportInfo[] = [];

  for (const exp of allExports) {
    // Skip index files (barrel exports) — they are entry points
    if (exp.file.endsWith("index.ts") || exp.file.endsWith("index.tsx")) continue;

    // Skip if name is imported somewhere
    if (importedNames.has(exp.name)) continue;

    unusedExports.push(exp);
  }

  for (const exp of unusedExports) {
    issues.push({
      file: getRelativePath(exp.file, cwd),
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
