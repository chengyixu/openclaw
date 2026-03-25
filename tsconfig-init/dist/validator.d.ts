import type { TsConfig } from './presets.js';
export interface ValidationIssue {
    severity: 'error' | 'warning' | 'info';
    option: string;
    message: string;
    suggestion?: string;
}
export declare function validateConfig(config: TsConfig): ValidationIssue[];
export declare function formatIssue(issue: ValidationIssue): string;
//# sourceMappingURL=validator.d.ts.map