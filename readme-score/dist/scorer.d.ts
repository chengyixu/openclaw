export interface SectionScore {
    name: string;
    score: number;
    maxScore: number;
    found: boolean;
    suggestions: string[];
}
export interface ReadmeReport {
    sections: SectionScore[];
    totalScore: number;
    maxTotal: number;
    grade: string;
    overallSuggestions: string[];
}
export declare function scoreReadme(content: string): ReadmeReport;
//# sourceMappingURL=scorer.d.ts.map