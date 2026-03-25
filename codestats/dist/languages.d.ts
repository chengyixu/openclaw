export interface LanguageInfo {
    name: string;
    extensions: string[];
    lineComment?: string;
    blockCommentStart?: string;
    blockCommentEnd?: string;
}
export declare const LANGUAGES: LanguageInfo[];
export declare function getLanguageByExtension(ext: string): LanguageInfo | undefined;
export declare function getLanguageByName(name: string): LanguageInfo | undefined;
//# sourceMappingURL=languages.d.ts.map