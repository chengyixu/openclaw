export interface CheckResult {
    name: string;
    score: number;
    issues: Issue[];
    summary: string;
}
export interface Issue {
    file: string;
    line: number;
    column: number;
    message: string;
    severity: "error" | "warning" | "info";
}
export interface HealthReport {
    project: string;
    checks: CheckResult[];
    overallScore: number;
    grade: Grade;
    suggestions: string[];
    totalFiles: number;
    totalLines: number;
}
export type Grade = "A" | "B" | "C" | "D" | "F";
export interface TsCheckOptions {
    cwd: string;
    json: boolean;
    ci: boolean;
    command: Command;
}
export type Command = "all" | "unused" | "any" | "cycles" | "coverage" | "returns";
//# sourceMappingURL=types.d.ts.map