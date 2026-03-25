import * as ts from "typescript";
import { CheckResult, Issue } from "../types";
import { getProjectSourceFiles, getRelativePath } from "../utils";

export function checkTypeCoverage(program: ts.Program, cwd: string): CheckResult {
  const issues: Issue[] = [];
  const sourceFiles = getProjectSourceFiles(program);
  const checker = program.getTypeChecker();

  let totalNodes = 0;
  let typedNodes = 0;
  let implicitAnyNodes = 0;

  const fileCoverage: Map<string, { total: number; typed: number }> = new Map();

  for (const sf of sourceFiles) {
    const relPath = getRelativePath(sf.fileName, cwd);
    let fileTotal = 0;
    let fileTyped = 0;

    ts.forEachChild(sf, function visit(node) {
      // Check identifiers and expressions that should have types
      if (
        ts.isIdentifier(node) ||
        ts.isPropertyAccessExpression(node) ||
        ts.isCallExpression(node) ||
        ts.isVariableDeclaration(node) ||
        ts.isParameter(node) ||
        ts.isPropertyDeclaration(node)
      ) {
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
              } catch {
                // skip if position can't be resolved
              }
            }
          } else {
            typedNodes++;
            fileTyped++;
          }
        } catch {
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
