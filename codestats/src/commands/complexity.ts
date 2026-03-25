import * as fs from "fs";
import chalk from "chalk";
import Table from "cli-table3";
import { scanDirectory, FileInfo } from "../scanner";

export interface FileComplexity {
  filePath: string;
  relativePath: string;
  language: string;
  complexity: number;
  functions: { name: string; complexity: number; line: number }[];
}

const COMPLEXITY_KEYWORDS = [
  /\bif\b/g,
  /\belse\s+if\b/g,
  /\bwhile\b/g,
  /\bfor\b/g,
  /\bcase\b/g,
  /\bcatch\b/g,
  /\b\?\?/g,
  /\?\./g,
  /&&/g,
  /\|\|/g,
  /\?\s*[^:]+\s*:/g, // ternary
];

function computeFileComplexity(filePath: string): number {
  let content: string;
  try {
    content = fs.readFileSync(filePath, "utf-8");
  } catch {
    return 0;
  }

  let complexity = 1; // base complexity

  for (const pattern of COMPLEXITY_KEYWORDS) {
    const matches = content.match(pattern);
    if (matches) {
      complexity += matches.length;
    }
  }

  return complexity;
}

function extractFunctions(content: string): { name: string; complexity: number; line: number }[] {
  const lines = content.split("\n");
  const functions: { name: string; complexity: number; line: number }[] = [];

  // Match function declarations, methods, arrow functions
  const funcPatterns = [
    /(?:function\s+)(\w+)/,
    /(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s*)?\(/,
    /(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s*)?\w*\s*=>/,
    /(?:public|private|protected|static|async)*\s*(\w+)\s*\([^)]*\)\s*(?::\s*\w+)?\s*\{/,
    /def\s+(\w+)\s*\(/,
    /fn\s+(\w+)\s*\(/,
    /func\s+(\w+)\s*\(/,
  ];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const pattern of funcPatterns) {
      const match = line.match(pattern);
      if (match && match[1] && !["if", "else", "for", "while", "switch", "catch", "return", "new", "class"].includes(match[1])) {
        // Find function body (simplified: count braces or indentation)
        let braceCount = 0;
        let started = false;
        let funcBody = "";
        for (let j = i; j < lines.length && j < i + 200; j++) {
          funcBody += lines[j] + "\n";
          for (const ch of lines[j]) {
            if (ch === "{") { braceCount++; started = true; }
            if (ch === "}") braceCount--;
          }
          if (started && braceCount <= 0) break;
        }

        let complexity = 1;
        for (const cp of COMPLEXITY_KEYWORDS) {
          const m = funcBody.match(cp);
          if (m) complexity += m.length;
        }

        functions.push({ name: match[1], complexity, line: i + 1 });
        break;
      }
    }
  }

  return functions;
}

export function analyzeComplexity(dir: string, excludes: string[]): FileComplexity[] {
  const files = scanDirectory(dir, excludes);
  const results: FileComplexity[] = [];

  const codeFiles = files.filter(f => f.language && [
    "TypeScript", "JavaScript", "Python", "Java", "C", "C++", "C#",
    "Go", "Rust", "Ruby", "PHP", "Swift", "Kotlin", "Scala", "Dart",
  ].includes(f.language.name));

  for (const file of codeFiles) {
    const complexity = computeFileComplexity(file.filePath);
    let content: string;
    try {
      content = fs.readFileSync(file.filePath, "utf-8");
    } catch {
      continue;
    }
    const functions = extractFunctions(content);

    results.push({
      filePath: file.filePath,
      relativePath: file.relativePath,
      language: file.language!.name,
      complexity,
      functions: functions.sort((a, b) => b.complexity - a.complexity).slice(0, 10),
    });
  }

  return results.sort((a, b) => b.complexity - a.complexity);
}

function complexityColor(c: number): string {
  if (c <= 5) return chalk.green(c.toString());
  if (c <= 10) return chalk.yellow(c.toString());
  if (c <= 20) return chalk.hex("#FFA500")(c.toString());
  return chalk.red.bold(c.toString());
}

export function printComplexity(results: FileComplexity[], limit: number = 20): void {
  console.log();
  console.log(chalk.bold.white("  Cyclomatic Complexity Analysis"));
  console.log(chalk.gray("  " + "\u2500".repeat(50)));
  console.log();

  const top = results.slice(0, limit);

  if (top.length === 0) {
    console.log(chalk.yellow("  No source files found to analyze."));
    return;
  }

  const table = new Table({
    head: [
      chalk.gray("File"),
      chalk.gray("Language"),
      chalk.gray("Complexity"),
      chalk.gray("Top Function"),
      chalk.gray("Fn Complexity"),
    ],
    style: { head: [], border: ["gray"] },
    colAligns: ["left", "left", "right", "left", "right"],
    colWidths: [40, 14, 12, 25, 15],
    wordWrap: true,
  });

  for (const file of top) {
    const topFn = file.functions[0];
    table.push([
      file.relativePath,
      file.language,
      complexityColor(file.complexity),
      topFn ? `${topFn.name}:${topFn.line}` : chalk.gray("-"),
      topFn ? complexityColor(topFn.complexity) : chalk.gray("-"),
    ]);
  }

  console.log(table.toString());
  console.log();
  console.log(chalk.gray(`  Showing top ${top.length} of ${results.length} files`));

  const avgComplexity = results.reduce((sum, r) => sum + r.complexity, 0) / results.length;
  console.log(`  ${chalk.gray("Average complexity:")} ${complexityColor(Math.round(avgComplexity))}`);
  console.log();
}
