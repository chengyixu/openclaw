export interface LintIssue {
  file: string;
  line: number;
  column: number;
  severity: 'error' | 'warning';
  rule: string;
  message: string;
}

export interface ValidateResult {
  file: string;
  valid: boolean;
  errors: LintIssue[];
}

export interface LintResult {
  file: string;
  issues: LintIssue[];
  passed: boolean;
}

export interface DiffEntry {
  path: string;
  type: 'added' | 'removed' | 'changed';
  oldValue?: unknown;
  newValue?: unknown;
}

export interface DiffResult {
  file1: string;
  file2: string;
  identical: boolean;
  differences: DiffEntry[];
}

export interface LintConfig {
  indentation: number;
  maxLineLength: number;
  requireQuotedStrings: boolean;
  noTrailingSpaces: boolean;
  noEmptyLines: boolean;
  requireNewlineAtEnd: boolean;
}

export const DEFAULT_LINT_CONFIG: LintConfig = {
  indentation: 2,
  maxLineLength: 120,
  requireQuotedStrings: false,
  noTrailingSpaces: true,
  noEmptyLines: false,
  requireNewlineAtEnd: true,
};

export interface OutputOptions {
  json: boolean;
  ci: boolean;
}
