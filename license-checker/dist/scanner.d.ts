export interface DepInfo {
    name: string;
    version: string;
    license: string;
    licenseFile: string | null;
    repository: string | null;
    author: string | null;
    path: string;
    depth: number;
    production: boolean;
}
export declare function scanDependencies(projectRoot: string, options?: {
    production?: boolean;
    depth?: number;
}): DepInfo[];
export declare function readLicenseText(projectRoot: string, packageName: string): string | null;
//# sourceMappingURL=scanner.d.ts.map