import { ParsedEnv, EnvEntry } from './parser';
export interface CheckResult {
    envFile: string;
    templateFile: string;
    missing: string[];
    extra: string[];
    empty: EnvEntry[];
    withDefaults: EnvEntry[];
    totalEnvVars: number;
    totalTemplateVars: number;
    isValid: boolean;
}
/**
 * Compare an env file against a template and produce a report.
 */
export declare function checkEnv(env: ParsedEnv, template: ParsedEnv): CheckResult;
//# sourceMappingURL=checker.d.ts.map