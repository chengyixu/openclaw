export interface PackageVersion {
    name: string;
    version: string;
    description?: string;
    license?: string;
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
    homepage?: string;
    repository?: {
        type?: string;
        url?: string;
    } | string;
    keywords?: string[];
    dist?: {
        tarball: string;
        unpackedSize?: number;
        fileCount?: number;
        shasum?: string;
    };
}
export interface PackageInfo {
    name: string;
    description?: string;
    license?: string;
    'dist-tags': Record<string, string>;
    versions: Record<string, PackageVersion>;
    time?: Record<string, string>;
    homepage?: string;
    repository?: {
        type?: string;
        url?: string;
    } | string;
    keywords?: string[];
    maintainers?: Array<{
        name: string;
        email?: string;
    }>;
}
export interface NpmDownloads {
    downloads: number;
    start: string;
    end: string;
    package: string;
}
export interface NpmSearchResult {
    objects: Array<{
        package: {
            name: string;
            version: string;
            description?: string;
            keywords?: string[];
            date?: string;
            links?: {
                npm?: string;
                homepage?: string;
                repository?: string;
            };
        };
        score: {
            final: number;
            detail: {
                quality: number;
                popularity: number;
                maintenance: number;
            };
        };
        searchScore: number;
    }>;
    total: number;
}
export interface SecurityAdvisory {
    id: number;
    title: string;
    severity: string;
    url: string;
    vulnerable_versions: string;
    patched_versions: string;
    overview?: string;
    recommendation?: string;
    cves?: string[];
}
export interface OsvVulnerability {
    id: string;
    summary?: string;
    details?: string;
    severity?: Array<{
        type: string;
        score: string;
    }>;
    affected?: Array<{
        package?: {
            name: string;
            ecosystem: string;
        };
        ranges?: Array<{
            type: string;
            events: Array<{
                introduced?: string;
                fixed?: string;
            }>;
        }>;
    }>;
    references?: Array<{
        type: string;
        url: string;
    }>;
}
export declare function getPackageInfo(name: string): Promise<PackageInfo>;
export declare function getPackageVersion(name: string, version?: string): Promise<PackageVersion>;
export declare function getLatestVersion(name: string): Promise<string>;
export declare function getDownloads(name: string, period?: string): Promise<NpmDownloads>;
export declare function searchPackages(query: string, size?: number): Promise<NpmSearchResult>;
export declare function getGitHubStars(repoUrl: string): Promise<number>;
export declare function getVulnerabilities(name: string, version: string): Promise<OsvVulnerability[]>;
