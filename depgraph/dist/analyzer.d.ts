import { DepNode } from './resolver';
export declare function findOutdated(root: DepNode): Promise<Map<string, string>>;
export interface CircularPath {
    path: string[];
}
export declare function findCircularDeps(root: DepNode): CircularPath[];
export declare function formatCircularReport(circulars: CircularPath[], useColor?: boolean): string;
export interface DuplicateInfo {
    name: string;
    versions: string[];
    count: number;
}
export declare function findDuplicates(root: DepNode): DuplicateInfo[];
export declare function formatDuplicateReport(duplicates: DuplicateInfo[], useColor?: boolean): string;
export interface LicenseSummary {
    license: string;
    packages: string[];
}
export declare function summarizeLicenses(root: DepNode): LicenseSummary[];
export declare function formatLicenseReport(summaries: LicenseSummary[], useColor?: boolean): string;
export declare function countNodes(node: DepNode): number;
export declare function totalSize(node: DepNode): number;
export declare function formatStats(root: DepNode, useColor?: boolean): string;
export interface DiffResult {
    added: Array<{
        name: string;
        version: string;
    }>;
    removed: Array<{
        name: string;
        version: string;
    }>;
    changed: Array<{
        name: string;
        from: string;
        to: string;
    }>;
}
export declare function diffPackageJsons(pkg1: Record<string, string>, pkg2: Record<string, string>): DiffResult;
export declare function formatDiffReport(diff: DiffResult, useColor?: boolean): string;
//# sourceMappingURL=analyzer.d.ts.map