export interface PackageSize {
    name: string;
    version: string;
    installSize: number;
    bundleSize: number;
    gzipSize: number;
    dependencyCount: number;
}
export interface PackageTreeNode {
    name: string;
    version: string;
    size: number;
    children: PackageTreeNode[];
}
export interface VersionSize {
    version: string;
    bundleSize: number;
    gzipSize: number;
}
export declare function getPackageSize(name: string): Promise<PackageSize>;
export declare function getPackageTree(name: string): Promise<{
    root: PackageTreeNode;
    depSizes: {
        name: string;
        size: number;
    }[];
}>;
export declare function getVersionHistory(name: string, count?: number): Promise<VersionSize[]>;
export declare function analyzeLocalProject(dir: string): Promise<{
    name: string;
    totalSize: number;
    deps: PackageSize[];
}>;
export declare function getAlternatives(name: string): {
    alt: string;
    reason: string;
}[] | null;
export declare function getAlternativesWithSizes(name: string): Promise<{
    original: PackageSize;
    alternatives: (PackageSize & {
        reason: string;
    })[];
} | null>;
//# sourceMappingURL=api.d.ts.map