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
export declare const DEFAULT_CONFIG: MdlintConfig;
//# sourceMappingURL=types.d.ts.map