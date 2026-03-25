import { PackageInfo } from './registry';
export interface DepNode {
    name: string;
    version: string;
    resolvedVersion?: string;
    license?: string;
    size?: number;
    dependencies: DepNode[];
    isDev?: boolean;
    isCircular?: boolean;
    depth: number;
}
export interface ResolveOptions {
    maxDepth: number;
    includeDev: boolean;
    showSizes: boolean;
    showLicenses: boolean;
}
export declare function readLocalPackageJson(filePath?: string): PackageInfo | null;
export declare function resolveTree(name: string, versionRange?: string, opts?: Partial<ResolveOptions>, visited?: Set<string>, depth?: number): Promise<DepNode>;
export declare function resolveFromPackageJson(pkgPath?: string, opts?: Partial<ResolveOptions>): Promise<DepNode>;
//# sourceMappingURL=resolver.d.ts.map