import * as ts from "typescript";
import { CheckResult, Issue } from "../types";
import { getProjectSourceFiles, getRelativePath } from "../utils";

function safeGetStart(node: ts.Node, sf: ts.SourceFile): number | null {
  try {
    return node.getStart(sf);
  } catch {
    return null;
  }
}

export function checkAnyUsage(program: ts.Program, cwd: string): CheckResult {
  const issues: Issue[] = [];
  const sourceFiles = getProjectSourceFiles(program);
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
            file: getRelativePath(sf.fileName, cwd),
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
                file: getRelativePath(sf.fileName, cwd),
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
      } catch {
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
