import { NpmAuditResult, ParsedVuln, Severity } from './types';
export declare function runNpmAudit(): NpmAuditResult;
export declare function parseVulns(result: NpmAuditResult, ignoreIds?: string[]): ParsedVuln[];
export declare function filterByIgnoreList(vulns: ParsedVuln[]): ParsedVuln[];
export declare function getSummary(vulns: ParsedVuln[]): Record<Severity, number>;
//# sourceMappingURL=audit.d.ts.map