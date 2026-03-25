interface MergeOptions {
    method?: "squash" | "merge" | "rebase";
    delete?: boolean;
    admin?: boolean;
}
export declare function merge(prNumber: string, options?: MergeOptions): void;
export {};
//# sourceMappingURL=merge.d.ts.map