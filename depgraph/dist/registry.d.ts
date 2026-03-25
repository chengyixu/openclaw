export interface PackageInfo {
    name: string;
    version: string;
    description?: string;
    license?: string;
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
    dist?: {
        unpackedSize?: number;
        tarball?: string;
        fileCount?: number;
    };
}
export interface RegistryVersions {
    'dist-tags': Record<string, string>;
    versions: Record<string, PackageInfo>;
}
export declare function fetchPackageInfo(name: string, version?: string): Promise<PackageInfo | null>;
export declare function fetchAllVersions(name: string): Promise<RegistryVersions | null>;
export declare function getLatestVersion(name: string): Promise<string | null>;
export declare function getPackageSize(name: string, version?: string): Promise<number | null>;
export declare function formatSize(bytes: number): string;
//# sourceMappingURL=registry.d.ts.map