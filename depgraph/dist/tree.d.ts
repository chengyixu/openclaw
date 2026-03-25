import { DepNode } from './resolver';
export interface RenderOptions {
    showSizes: boolean;
    showLicenses: boolean;
    showOutdated: boolean;
    outdatedMap: Map<string, string>;
    useColor: boolean;
}
export declare function renderTree(root: DepNode, opts?: Partial<RenderOptions>): string;
export declare function treeToJson(root: DepNode): object;
//# sourceMappingURL=tree.d.ts.map