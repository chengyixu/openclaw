export interface PatternEntry {
    name: string;
    pattern: string;
    description: string;
    examples: string[];
}
export declare function getPattern(name: string): PatternEntry | undefined;
export declare function listPatterns(): string[];
export declare function showPattern(name: string): string;
export declare function showAllPatterns(): string;
//# sourceMappingURL=patterns.d.ts.map