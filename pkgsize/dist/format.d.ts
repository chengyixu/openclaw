import { PackageSize, VersionSize } from './api';
export declare function formatBytes(bytes: number): string;
export declare function parseBytes(input: string): number;
export declare function printPackageSize(pkg: PackageSize): void;
export declare function printCompareTable(packages: PackageSize[]): void;
export declare function printTree(name: string, depSizes: {
    name: string;
    size: number;
}[]): void;
export declare function printHistory(name: string, versions: VersionSize[]): void;
export declare function printLocalAnalysis(projectName: string, totalSize: number, deps: PackageSize[]): void;
export declare function printAlternatives(original: PackageSize, alternatives: (PackageSize & {
    reason: string;
})[]): void;
export declare function printBudgetCheck(budget: number, currentSize: number, pkg: PackageSize | null): void;
//# sourceMappingURL=format.d.ts.map