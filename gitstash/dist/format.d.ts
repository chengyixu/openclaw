import { StashMeta } from "./metadata";
import { StashEntry } from "./git";
export declare function formatStashEntry(entry: StashEntry, meta?: StashMeta): string;
export declare function formatMetaEntry(meta: StashMeta, index?: number): string;
export declare function success(msg: string): void;
export declare function error(msg: string): void;
export declare function info(msg: string): void;
export declare function warn(msg: string): void;
export declare function header(msg: string): void;
//# sourceMappingURL=format.d.ts.map