export interface SecurityScore {
    score: number;
    grade: 'A' | 'B' | 'C' | 'D' | 'F';
    factors: SecurityFactor[];
}
export interface SecurityFactor {
    name: string;
    score: number;
    maxScore: number;
    description: string;
    status: 'pass' | 'warn' | 'fail';
}
export interface DetailedVulnerability {
    id: string;
    package: string;
    version: string;
    severity: string;
    cvssScore?: number;
    summary: string;
    fixedIn?: string;
    url?: string;
    cves: string[];
    isDirect: boolean;
}
export interface SecurityReport {
    packageName: string;
    version: string;
    score: SecurityScore;
    vulnerabilities: DetailedVulnerability[];
    summary: {
        totalDeps: number;
        checkedDeps: number;
        vulnerableDeps: number;
        totalVulns: number;
        critical: number;
        high: number;
        moderate: number;
        low: number;
    };
    recommendations: string[];
}
export declare function fullSecurityAudit(name: string): Promise<SecurityReport>;
