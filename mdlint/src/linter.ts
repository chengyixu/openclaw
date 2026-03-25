import * as fs from "fs";
import * as path from "path";
import { MdlintConfig, LintResult, LintIssue } from "./types";
import { ALL_RULES, getRuleByName } from "./rules";

export function lintFile(filePath: string, config: MdlintConfig): LintResult {
  const content = fs.readFileSync(filePath, "utf-8");
  const lines = content.split("\n");
  const issues: LintIssue[] = [];

  for (const rule of ALL_RULES) {
    const ruleConfig = config.rules[rule.name];
    if (!ruleConfig || !ruleConfig.enabled) continue;

    const ruleIssues = rule.check(lines, ruleConfig);
    issues.push(...ruleIssues);
  }

  // Sort by line number
  issues.sort((a, b) => a.line - b.line || a.column - b.column);

  return {
    file: filePath,
    issues,
  };
}

export function fixFile(filePath: string, config: MdlintConfig): LintResult {
  let content = fs.readFileSync(filePath, "utf-8");
  const originalIssues = lintFile(filePath, config);
  let fixedCount = 0;

  for (const rule of ALL_RULES) {
    const ruleConfig = config.rules[rule.name];
    if (!ruleConfig || !ruleConfig.enabled) continue;

    const before = content;
    content = rule.fix(content, ruleConfig);
    if (content !== before) {
      fixedCount++;
    }
  }

  if (fixedCount > 0) {
    fs.writeFileSync(filePath, content, "utf-8");
  }

  // Re-lint to find remaining issues
  const remaining = lintFile(filePath, config);
  const totalFixed = originalIssues.issues.filter((i) => i.fixable).length;

  return {
    file: filePath,
    issues: remaining.issues,
    fixed: totalFixed,
  };
}

export function scoreFile(filePath: string, config: MdlintConfig): number {
  const result = lintFile(filePath, config);
  const content = fs.readFileSync(filePath, "utf-8");
  const lineCount = content.split("\n").length;

  if (lineCount === 0) return 100;

  // Base score of 100, deduct points per issue
  const errorDeduction = 5;
  const warningDeduction = 2;

  let deductions = 0;
  for (const issue of result.issues) {
    if (issue.severity === "error") {
      deductions += errorDeduction;
    } else {
      deductions += warningDeduction;
    }
  }

  // Scale deductions by file size to keep scores meaningful
  const scaleFactor = Math.max(1, lineCount / 50);
  const scaledDeductions = deductions / scaleFactor;

  return Math.max(0, Math.round(100 - scaledDeductions));
}

export function findMarkdownFiles(target: string): string[] {
  const stat = fs.statSync(target);

  if (stat.isFile()) {
    if (target.endsWith(".md")) {
      return [target];
    }
    return [];
  }

  if (stat.isDirectory()) {
    const files: string[] = [];
    walkDir(target, files);
    return files.sort();
  }

  return [];
}

function walkDir(dir: string, result: string[]): void {
  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);

    if (entry.name.startsWith(".") || entry.name === "node_modules") {
      continue;
    }

    if (entry.isDirectory()) {
      walkDir(fullPath, result);
    } else if (entry.isFile() && entry.name.endsWith(".md")) {
      result.push(fullPath);
    }
  }
}
