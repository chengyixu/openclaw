export interface LintIssue {
  rule: string;
  message: string;
  line: number;
  column: number;
  severity: "error" | "warning";
  fixable: boolean;
}

export interface LintResult {
  file: string;
  issues: LintIssue[];
  fixed?: number;
}

export interface RuleConfig {
  enabled: boolean;
  severity: "error" | "warning";
  options?: Record<string, unknown>;
}

export interface MdlintConfig {
  rules: Record<string, RuleConfig>;
}

export interface Rule {
  name: string;
  description: string;
  check(lines: string[], config: RuleConfig): LintIssue[];
  fix(content: string, config: RuleConfig): string;
}

export const DEFAULT_CONFIG: MdlintConfig = {
  rules: {
    "heading-levels": { enabled: true, severity: "error" },
    "list-spacing": { enabled: true, severity: "warning" },
    "line-length": {
      enabled: true,
      severity: "warning",
      options: { max: 120 },
    },
    "trailing-whitespace": { enabled: true, severity: "warning" },
    "blank-lines": { enabled: true, severity: "warning" },
    "no-trailing-newline": { enabled: true, severity: "warning" },
    "consecutive-blank-lines": { enabled: true, severity: "warning" },
    "heading-blank-lines": { enabled: true, severity: "warning" },
  },
};
