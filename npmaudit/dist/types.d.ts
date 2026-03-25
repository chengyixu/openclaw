export type Severity = 'info' | 'low' | 'moderate' | 'high' | 'critical';
export interface NpmVulnerability {
    name: string;
    severity: Severity;
    isDirect: boolean;
    via: Array<string | ViaEntry>;
    effects: string[];
    range: string;
    nodes: string[];
    fixAvailable: boolean | FixInfo;
}
export interface ViaEntry {
    source: number;
    name: string;
    dependency: string;
    title: string;
    url: string;
    severity: Severity;
    cwe: string[];
    cvss: {
        score: number;
        vectorString: string | null;
    };
    range: string;
}
export interface FixInfo {
    name: string;
    version: string;
    isSemVerMajor: boolean;
}
export interface NpmAuditResult {
    auditReportVersion: number;
    vulnerabilities: Record<string, NpmVulnerability>;
    metadata: {
        vulnerabilities: Record<Severity, number>;
        dependencies: {
            prod: number;
            dev: number;
            optional: number;
            peer: number;
            peerOptional: number;
            total: number;
        };
    };
}
export interface ParsedVuln {
    package: string;
    severity: Severity;
    title: string;
    url: string;
    cwe: string[];
    cvssScore: number;
    range: string;
    fixAvailable: boolean;
    fixCommand: string;
    fixIsMajor: boolean;
    isDirect: boolean;
    via: string[];
    effects: string[];
}
export interface IgnoreEntry {
    id: string;
    reason: string;
    addedAt: string;
}
export interface HistoryEntry {
    timestamp: string;
    cwd: string;
    summary: Record<Severity, number>;
    total: number;
    vulns: ParsedVuln[];
}
export interface AuditConfig {
    ignoreList: IgnoreEntry[];
    history: HistoryEntry[];
}
//# sourceMappingURL=types.d.ts.map