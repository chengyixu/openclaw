import { MdlintConfig, LintResult } from "./types";
export declare function lintFile(filePath: string, config: MdlintConfig): LintResult;
export declare function fixFile(filePath: string, config: MdlintConfig): LintResult;
export declare function scoreFile(filePath: string, config: MdlintConfig): number;
export declare function findMarkdownFiles(target: string): string[];
//# sourceMappingURL=linter.d.ts.map