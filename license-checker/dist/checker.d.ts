import { DepInfo } from "./scanner";
export interface CheckResult {
    passed: boolean;
    violations: DepInfo[];
    allowed: DepInfo[];
}
/**
 * Check dependencies against an allow list.
 * Only the listed licenses are permitted.
 */
export declare function checkAllow(deps: DepInfo[], allowList: string[]): CheckResult;
/**
 * Check dependencies against a deny list.
 * The listed licenses are prohibited.
 */
export declare function checkDeny(deps: DepInfo[], denyList: string[]): CheckResult;
export declare function formatViolations(result: CheckResult, mode: "allow" | "deny"): string;
//# sourceMappingURL=checker.d.ts.map