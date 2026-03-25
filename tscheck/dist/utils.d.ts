import * as ts from "typescript";
import { Grade } from "./types";
export declare function findTsConfig(cwd: string): string | null;
export declare function loadProgram(cwd: string): {
    program: ts.Program;
    configPath: string;
} | null;
export declare function isProjectFile(sourceFile: ts.SourceFile): boolean;
export declare function getRelativePath(filePath: string, cwd: string): string;
export declare function scoreToGrade(score: number): Grade;
export declare function countLines(program: ts.Program, cwd: string): number;
export declare function getProjectSourceFiles(program: ts.Program): ts.SourceFile[];
export declare function readTsConfigRaw(configPath: string): Record<string, any> | null;
//# sourceMappingURL=utils.d.ts.map