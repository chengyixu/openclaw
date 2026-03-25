import { LanguageInfo } from "./languages";
export interface FileInfo {
    filePath: string;
    relativePath: string;
    extension: string;
    language: LanguageInfo | undefined;
    size: number;
    lines: number;
    codeLines: number;
    blankLines: number;
    commentLines: number;
}
export declare function scanDirectory(dir: string, excludePatterns?: string[]): FileInfo[];
//# sourceMappingURL=scanner.d.ts.map