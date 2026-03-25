import * as ts from "typescript";
import * as path from "path";
import { CheckResult, Issue } from "../types";
import { getProjectSourceFiles, getRelativePath } from "../utils";

interface ImportEdge {
  from: string;
  to: string;
}

export function checkImportCycles(program: ts.Program, cwd: string): CheckResult {
  const issues: Issue[] = [];
  const sourceFiles = getProjectSourceFiles(program);

  // Build adjacency list of imports
  const graph = new Map<string, Set<string>>();
  const allFiles = new Set<string>();

  for (const sf of sourceFiles) {
    const fromFile = sf.fileName;
    allFiles.add(fromFile);
    if (!graph.has(fromFile)) graph.set(fromFile, new Set());

    ts.forEachChild(sf, (node) => {
      if (
        ts.isImportDeclaration(node) &&
        ts.isStringLiteral(node.moduleSpecifier)
      ) {
        const moduleSpec = node.moduleSpecifier.text;
        // Only check relative imports (project-internal)
        if (moduleSpec.startsWith(".")) {
          const resolvedModule = ts.resolveModuleName(
            moduleSpec,
            fromFile,
            program.getCompilerOptions(),
            ts.sys
          );
          if (resolvedModule.resolvedModule) {
            const toFile = resolvedModule.resolvedModule.resolvedFileName;
            if (!toFile.includes("node_modules")) {
              graph.get(fromFile)!.add(toFile);
              allFiles.add(toFile);
            }
          }
        }
      }
    });
  }

  // Detect cycles using DFS
  const cycles: string[][] = [];
  const visited = new Set<string>();
  const recursionStack = new Set<string>();
  const pathStack: string[] = [];

  function dfs(node: string): void {
    visited.add(node);
    recursionStack.add(node);
    pathStack.push(node);

    const neighbors = graph.get(node) || new Set();
    for (const neighbor of neighbors) {
      if (!visited.has(neighbor)) {
        dfs(neighbor);
      } else if (recursionStack.has(neighbor)) {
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
  const uniqueCycles = new Map<string, string[]>();
  for (const cycle of cycles) {
    const normalized = cycle.slice(0, -1).map((f) => getRelativePath(f, cwd));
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
