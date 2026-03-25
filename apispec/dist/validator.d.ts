export interface ValidationError {
    path: string;
    message: string;
    severity: 'error' | 'warning' | 'info';
}
export interface ValidationResult {
    valid: boolean;
    errors: ValidationError[];
    warnings: ValidationError[];
    info: ValidationError[];
    summary: string;
}
declare function loadSpec(filePath: string): any;
export declare function validateSpec(filePath: string): ValidationResult;
export { loadSpec };
//# sourceMappingURL=validator.d.ts.map