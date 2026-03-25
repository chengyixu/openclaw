import * as ts from "typescript";
import * as path from "path";
import * as fs from "fs";
import { Grade } from "./types";

export function findTsConfig(cwd: string): string | null {
  const configPath = ts.findConfigFile(cwd, ts.sys.fileExists, "tsconfig.json");
  return configPath || null;
}

export function loadProgram(cwd: string): { program: ts.Program; configPath: string } | null {
  const configPath = findTsConfig(cwd);
  if (!configPath) return null;

  const configFile = ts.readConfigFile(configPath, ts.sys.readFile);
  if (configFile.error) return null;

  const parsed = ts.parseJsonConfigFileContent(
    configFile.config,
    ts.sys,
    path.dirname(configPath)
  );

  const program = ts.createProgram({
    rootNames: parsed.fileNames,
    options: parsed.options,
  });

  return { program, configPath };
}

export function isProjectFile(sourceFile: ts.SourceFile): boolean {
  const filePath = sourceFile.fileName;
  return (
    !filePath.includes("node_modules") &&
    !filePath.endsWith(".d.ts") &&
    (filePath.endsWith(".ts") || filePath.endsWith(".tsx"))
  );
}

export function getRelativePath(filePath: string, cwd: string): string {
  return path.relative(cwd, filePath);
}

export function scoreToGrade(score: number): Grade {
  if (score >= 90) return "A";
  if (score >= 75) return "B";
  if (score >= 60) return "C";
  if (score >= 40) return "D";
  return "F";
}

export function countLines(program: ts.Program, cwd: string): number {
  let total = 0;
  for (const sf of program.getSourceFiles()) {
    if (isProjectFile(sf)) {
      total += sf.getLineAndCharacterOfPosition(sf.getEnd()).line + 1;
    }
  }
  return total;
}

export function getProjectSourceFiles(program: ts.Program): ts.SourceFile[] {
  return program.getSourceFiles().filter(isProjectFile);
}

export function readTsConfigRaw(configPath: string): Record<string, any> | null {
  try {
    const content = fs.readFileSync(configPath, "utf-8");
    return JSON.parse(content);
  } catch {
    return null;
  }
}
