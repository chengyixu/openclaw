export interface DepNode {
    name: string;
    version: string;
    license?: string;
    size?: number;
    dependencies: DepNode[];
    depth: number;
    circular?: boolean;
}
export interface PackageSummary {
    name: string;
    version: string;
    description?: string;
    license?: string;
    homepage?: string;
    repository?: string;
    lastPublish?: string;
    weeklyDownloads: number;
    monthlyDownloads: number;
    stars: number;
    maintainers: string[];
    keywords: string[];
    unpackedSize: number;
    fileCount: number;
    depCount: number;
    depTree: DepNode;
}
export interface CompareResult {
    packages: PackageSummary[];
}
export interface VulnReport {
    packageName: string;
    version: string;
    vulnerabilities: Array<{
        id: string;
        summary: string;
        severity: string;
        fixedIn?: string;
        url?: string;
    }>;
    depVulnerabilities: Array<{
        packageName: string;
        version: string;
        id: string;
        summary: string;
        severity: string;
    }>;
    totalCount: number;
    criticalCount: number;
    highCount: number;
    moderateCount: number;
    lowCount: number;
}
export interface SizeReport {
    name: string;
    version: string;
    selfSize: number;
    selfFileCount: number;
    totalInstallSize: number;
    totalPackages: number;
    largest: Array<{
        name: string;
        version: string;
        size: number;
    }>;
}
export interface LicenseReport {
    name: string;
    version: string;
    license: string;
    dependencies: Array<{
        name: string;
        version: string;
        license: string;
        risk: 'ok' | 'warning' | 'danger';
        reason?: string;
    }>;
    summary: Record<string, number>;
    issues: string[];
}
export interface Alternative {
    name: string;
    version: string;
    description: string;
    weeklyDownloads: number;
    score: number;
    stars: number;
    license?: string;
    lastPublish?: string;
}
export interface BatchResult {
    name: string;
    version: string;
    license?: string;
    weeklyDownloads: number;
    unpackedSize: number;
    depCount: number;
    lastPublish?: string;
    vulnerabilities: number;
}
export declare function formatBytes(bytes: number): string;
declare function formatNumber(n: number): string;
export declare function buildDepTree(name: string, version?: string, depth?: number, visited?: Set<string>): Promise<DepNode>;
export declare function analyzePackage(name: string): Promise<PackageSummary>;
export declare function comparePackages(names: string[]): Promise<CompareResult>;
export declare function auditPackage(name: string): Promise<VulnReport>;
export declare function analyzeSize(name: string): Promise<SizeReport>;
export declare function analyzeLicenses(name: string): Promise<LicenseReport>;
export declare function findAlternatives(name: string): Promise<Alternative[]>;
export declare function batchCheck(pkgJsonPath: string): Promise<BatchResult[]>;
export { formatNumber };
