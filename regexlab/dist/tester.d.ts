export interface MatchResult {
    match: string;
    index: number;
    groups: string[];
    namedGroups?: Record<string, string>;
}
export interface TestResult {
    matches: boolean;
    fullMatch: boolean;
    matchResults: MatchResult[];
    input: string;
    pattern: string;
    flags: string;
}
export declare function parseFlags(pattern: string): {
    pattern: string;
    flags: string;
};
export declare function testRegex(pattern: string, input: string, flags?: string): TestResult;
export declare function formatTestResult(result: TestResult): string;
export declare function highlightMatches(input: string, matches: MatchResult[]): string;
export declare function matchAll(pattern: string, input: string, flags?: string): string;
export declare function generateRegex(examples: string[]): string;
export declare function benchmarkRegex(pattern: string, input: string, iterations?: number): string;
//# sourceMappingURL=tester.d.ts.map