import { EnvFile } from './parser';
import { SecretWarning } from './secrets';
export interface ValidationResult {
    file: string;
    errors: ValidationError[];
    warnings: ValidationWarning[];
    secrets: SecretWarning[];
    isValid: boolean;
}
export interface ValidationError {
    key: string;
    message: string;
    line?: number;
}
export interface ValidationWarning {
    key: string;
    message: string;
    line?: number;
}
/**
 * Validate an env file against an example/template file.
 * Returns errors for missing required vars, warnings for extra vars.
 */
export declare function validateAgainstExample(envFile: EnvFile, exampleFile: EnvFile): ValidationResult;
/**
 * Validate an env file standalone (no example).
 * Checks for:
 *  - Empty values
 *  - Duplicate keys
 *  - Secrets
 *  - Git tracking
 */
export declare function validateStandalone(envFile: EnvFile): ValidationResult;
//# sourceMappingURL=validator.d.ts.map