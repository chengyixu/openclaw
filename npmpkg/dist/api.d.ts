export interface PackageInfo {
    name: string;
    description: string;
    version: string;
    license: string;
    homepage: string;
    repository: string;
    dependencies: Record<string, string>;
    devDependencies: Record<string, string>;
    maintainers: Array<{
        name: string;
        email: string;
    }>;
    keywords: string[];
    deprecated?: string;
    time: Record<string, string>;
    versions: string[];
}
export interface DownloadCount {
    downloads: number;
    package: string;
}
export interface BundleSize {
    gzip: number;
    size: number;
    dependencyCount: number;
}
export interface SearchResult {
    name: string;
    description: string;
    version: string;
    date: string;
    keywords: string[];
    publisher: {
        username: string;
    };
}
export declare function getPackageInfo(name: string): Promise<PackageInfo>;
export declare function getWeeklyDownloads(name: string): Promise<number>;
export declare function getBundleSize(name: string, version?: string): Promise<BundleSize | null>;
export declare function searchPackages(query: string, count?: number): Promise<SearchResult[]>;
export declare function checkAvailability(name: string): Promise<boolean>;
export declare function getDependencyTree(name: string, maxDepth: number, currentDepth?: number, visited?: Set<string>): Promise<any>;
