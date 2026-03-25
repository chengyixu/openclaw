export interface FormatOptions {
    indent: number;
    lineWidth: number;
    singleQuote: boolean;
    sortKeys: boolean;
    inPlace: boolean;
}
export declare function formatFile(filePath: string, options?: Partial<FormatOptions>): string;
//# sourceMappingURL=formatter.d.ts.map