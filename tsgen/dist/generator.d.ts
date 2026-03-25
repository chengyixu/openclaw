/**
 * Core TypeScript type generator from JSON data.
 */
export interface GeneratorOptions {
    rootName: string;
    exportKeyword: boolean;
    arrayMode: 'first' | 'union';
}
export declare class TypeGenerator {
    private interfaces;
    private usedNames;
    private options;
    constructor(options?: Partial<GeneratorOptions>);
    /**
     * Generate TypeScript interfaces from one or more JSON samples.
     * When multiple samples are provided, optional field detection is enabled.
     */
    generate(samples: unknown[]): string;
    private inferAndRegister;
    private handleArray;
    private handleObject;
    /**
     * Merge multiple JSON samples to detect optional fields.
     */
    private mergeAndRegister;
    private buildOutput;
    private buildTypeAlias;
    private uniqueName;
    private pascalCase;
    private singularize;
    private safePropertyName;
}
//# sourceMappingURL=generator.d.ts.map