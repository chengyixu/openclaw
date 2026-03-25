import * as ts from "typescript";
import { CheckResult, Issue } from "../types";
import { getProjectSourceFiles, getRelativePath } from "../utils";

export function checkMissingReturnTypes(program: ts.Program, cwd: string): CheckResult {
  const issues: Issue[] = [];
  const sourceFiles = getProjectSourceFiles(program);

  let totalFunctions = 0;
  let missingReturnTypes = 0;

  for (const sf of sourceFiles) {
    const relPath = getRelativePath(sf.fileName, cwd);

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
        } else if (parent && ts.isPropertyAssignment(parent)) {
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
          } catch {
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
