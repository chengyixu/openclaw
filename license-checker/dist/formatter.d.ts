import { DepInfo } from "./scanner";
export type OutputFormat = "table" | "json" | "csv" | "markdown";
export declare function formatTable(deps: DepInfo[]): string;
export declare function formatJSON(deps: DepInfo[]): string;
export declare function formatCSV(deps: DepInfo[]): string;
export declare function formatMarkdown(deps: DepInfo[]): string;
export declare function formatGrouped(deps: DepInfo[]): string;
export declare function generateNotice(deps: DepInfo[]): string;
export declare function format(deps: DepInfo[], fmt: OutputFormat): string;
//# sourceMappingURL=formatter.d.ts.map