export declare function formatNumber(n: number): string;
export declare function formatBytes(bytes: number): string;
export declare function formatDate(iso: string): string;
export declare function infoBox(pkg: {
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
}, downloads: number): string;
export declare function compareTable(packages: Array<{
    name: string;
    version: string;
    license: string;
    description: string;
    depsCount: number;
    downloads: number;
    deprecated?: string;
}>): string;
export declare function searchTable(results: Array<{
    name: string;
    description: string;
    version: string;
    date: string;
    publisher: {
        username: string;
    };
}>, downloads: Map<string, number>): string;
export declare function versionsList(name: string, versions: string[], time: Record<string, string>): string;
export declare function depsTree(node: any, prefix?: string, isLast?: boolean): string;
