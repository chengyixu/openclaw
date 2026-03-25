import { Rule, LintIssue, RuleConfig } from "./types";

// Rule: heading-levels
// Headings should increment by one level at a time (no skipping h1 -> h3)
const headingLevels: Rule = {
  name: "heading-levels",
  description: "Headings should not skip levels (e.g., h1 to h3)",
  check(lines: string[], _config: RuleConfig): LintIssue[] {
    const issues: LintIssue[] = [];
    let lastLevel = 0;

    for (let i = 0; i < lines.length; i++) {
      const match = lines[i].match(/^(#{1,6})\s/);
      if (match) {
        const level = match[1].length;
        if (lastLevel > 0 && level > lastLevel + 1) {
          issues.push({
            rule: "heading-levels",
            message: `Heading level skipped from h${lastLevel} to h${level}`,
            line: i + 1,
            column: 1,
            severity: _config.severity,
            fixable: false,
          });
        }
        lastLevel = level;
      }
    }

    return issues;
  },
  fix(content: string, _config: RuleConfig): string {
    // Heading level skips cannot be auto-fixed safely
    return content;
  },
};

// Rule: list-spacing
// Lists should have consistent spacing (blank line before and after list blocks)
const listSpacing: Rule = {
  name: "list-spacing",
  description: "Lists should have blank lines before and after",
  check(lines: string[], _config: RuleConfig): LintIssue[] {
    const issues: LintIssue[] = [];
    const isListItem = (line: string) => /^\s*[-*+]\s|^\s*\d+\.\s/.test(line);

    for (let i = 0; i < lines.length; i++) {
      if (isListItem(lines[i])) {
        // Check for blank line before list start
        if (
          i > 0 &&
          !isListItem(lines[i - 1]) &&
          lines[i - 1].trim() !== ""
        ) {
          issues.push({
            rule: "list-spacing",
            message: "Missing blank line before list",
            line: i + 1,
            column: 1,
            severity: _config.severity,
            fixable: true,
          });
        }

        // Check for blank line after list end
        if (
          i < lines.length - 1 &&
          !isListItem(lines[i + 1]) &&
          lines[i + 1].trim() !== "" &&
          (i + 1 >= lines.length - 1 || !isListItem(lines[i + 2]))
        ) {
          // Only flag if this is the last item in the list
          const isLastInList =
            i + 1 < lines.length && !isListItem(lines[i + 1]);
          if (isLastInList) {
            issues.push({
              rule: "list-spacing",
              message: "Missing blank line after list",
              line: i + 1,
              column: 1,
              severity: _config.severity,
              fixable: true,
            });
          }
        }
      }
    }

    return issues;
  },
  fix(content: string, _config: RuleConfig): string {
    const lines = content.split("\n");
    const result: string[] = [];
    const isListItem = (line: string) => /^\s*[-*+]\s|^\s*\d+\.\s/.test(line);

    for (let i = 0; i < lines.length; i++) {
      if (isListItem(lines[i])) {
        // Add blank line before list start
        if (
          i > 0 &&
          !isListItem(lines[i - 1]) &&
          lines[i - 1].trim() !== "" &&
          result[result.length - 1]?.trim() !== ""
        ) {
          result.push("");
        }
      } else if (
        i > 0 &&
        isListItem(lines[i - 1]) &&
        lines[i].trim() !== ""
      ) {
        // Add blank line after list end
        if (result[result.length - 1]?.trim() !== "") {
          result.push("");
        }
      }
      result.push(lines[i]);
    }

    return result.join("\n");
  },
};

// Rule: line-length
// Lines should not exceed a maximum length
const lineLength: Rule = {
  name: "line-length",
  description: "Lines should not exceed maximum length",
  check(lines: string[], config: RuleConfig): LintIssue[] {
    const issues: LintIssue[] = [];
    const max = (config.options?.max as number) || 120;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      // Skip code blocks, tables, links, and headings
      if (
        line.startsWith("```") ||
        line.startsWith("|") ||
        line.startsWith("#") ||
        /^\s*!\[/.test(line) ||
        /^\s*\[/.test(line)
      ) {
        continue;
      }
      if (line.length > max) {
        issues.push({
          rule: "line-length",
          message: `Line length ${line.length} exceeds maximum ${max}`,
          line: i + 1,
          column: max + 1,
          severity: config.severity,
          fixable: false,
        });
      }
    }

    return issues;
  },
  fix(content: string, _config: RuleConfig): string {
    // Line length cannot be auto-fixed safely without breaking content
    return content;
  },
};

// Rule: trailing-whitespace
// Lines should not have trailing whitespace
const trailingWhitespace: Rule = {
  name: "trailing-whitespace",
  description: "Lines should not have trailing whitespace",
  check(lines: string[], _config: RuleConfig): LintIssue[] {
    const issues: LintIssue[] = [];
    let inCodeBlock = false;

    for (let i = 0; i < lines.length; i++) {
      if (lines[i].startsWith("```")) {
        inCodeBlock = !inCodeBlock;
        continue;
      }
      if (inCodeBlock) continue;

      if (/\s+$/.test(lines[i]) && lines[i].trim().length > 0) {
        // Allow two trailing spaces (markdown line break)
        if (lines[i].endsWith("  ") && !lines[i].endsWith("   ")) {
          continue;
        }
        issues.push({
          rule: "trailing-whitespace",
          message: "Trailing whitespace found",
          line: i + 1,
          column: lines[i].trimEnd().length + 1,
          severity: _config.severity,
          fixable: true,
        });
      }
    }

    return issues;
  },
  fix(content: string, _config: RuleConfig): string {
    const lines = content.split("\n");
    let inCodeBlock = false;

    return lines
      .map((line) => {
        if (line.startsWith("```")) {
          inCodeBlock = !inCodeBlock;
          return line;
        }
        if (inCodeBlock) return line;

        // Preserve intentional double-space line breaks
        if (line.endsWith("  ") && !line.endsWith("   ")) {
          return line;
        }
        return line.trimEnd();
      })
      .join("\n");
  },
};

// Rule: blank-lines
// File should end with a single newline
const blankLines: Rule = {
  name: "blank-lines",
  description: "File should end with exactly one blank line",
  check(lines: string[], _config: RuleConfig): LintIssue[] {
    const issues: LintIssue[] = [];
    const content = lines.join("\n");

    if (content.length > 0 && !content.endsWith("\n")) {
      issues.push({
        rule: "blank-lines",
        message: "File should end with a newline",
        line: lines.length,
        column: 1,
        severity: _config.severity,
        fixable: true,
      });
    }

    return issues;
  },
  fix(content: string, _config: RuleConfig): string {
    if (content.length > 0 && !content.endsWith("\n")) {
      return content + "\n";
    }
    return content;
  },
};

// Rule: consecutive-blank-lines
// No more than one consecutive blank line
const consecutiveBlankLines: Rule = {
  name: "consecutive-blank-lines",
  description: "No more than one consecutive blank line",
  check(lines: string[], _config: RuleConfig): LintIssue[] {
    const issues: LintIssue[] = [];
    let blankCount = 0;

    for (let i = 0; i < lines.length; i++) {
      if (lines[i].trim() === "") {
        blankCount++;
        if (blankCount > 1) {
          issues.push({
            rule: "consecutive-blank-lines",
            message: "Multiple consecutive blank lines",
            line: i + 1,
            column: 1,
            severity: _config.severity,
            fixable: true,
          });
        }
      } else {
        blankCount = 0;
      }
    }

    return issues;
  },
  fix(content: string, _config: RuleConfig): string {
    return content.replace(/\n{3,}/g, "\n\n");
  },
};

// Rule: heading-blank-lines
// Headings should be surrounded by blank lines
const headingBlankLines: Rule = {
  name: "heading-blank-lines",
  description: "Headings should be surrounded by blank lines",
  check(lines: string[], _config: RuleConfig): LintIssue[] {
    const issues: LintIssue[] = [];
    const isHeading = (line: string) => /^#{1,6}\s/.test(line);

    for (let i = 0; i < lines.length; i++) {
      if (isHeading(lines[i])) {
        if (i > 0 && lines[i - 1].trim() !== "") {
          issues.push({
            rule: "heading-blank-lines",
            message: "Missing blank line before heading",
            line: i + 1,
            column: 1,
            severity: _config.severity,
            fixable: true,
          });
        }
        if (
          i < lines.length - 1 &&
          lines[i + 1].trim() !== ""
        ) {
          issues.push({
            rule: "heading-blank-lines",
            message: "Missing blank line after heading",
            line: i + 1,
            column: 1,
            severity: _config.severity,
            fixable: true,
          });
        }
      }
    }

    return issues;
  },
  fix(content: string, _config: RuleConfig): string {
    const lines = content.split("\n");
    const result: string[] = [];
    const isHeading = (line: string) => /^#{1,6}\s/.test(line);

    for (let i = 0; i < lines.length; i++) {
      if (isHeading(lines[i])) {
        // Add blank line before heading if needed
        if (
          result.length > 0 &&
          result[result.length - 1].trim() !== ""
        ) {
          result.push("");
        }
        result.push(lines[i]);
        // Add blank line after heading if needed
        if (
          i < lines.length - 1 &&
          lines[i + 1].trim() !== ""
        ) {
          result.push("");
        }
      } else {
        result.push(lines[i]);
      }
    }

    return result.join("\n");
  },
};

// Export all rules
export const ALL_RULES: Rule[] = [
  headingLevels,
  listSpacing,
  lineLength,
  trailingWhitespace,
  blankLines,
  consecutiveBlankLines,
  headingBlankLines,
];

export function getRuleByName(name: string): Rule | undefined {
  return ALL_RULES.find((r) => r.name === name);
}
