import * as fs from "fs";
import * as path from "path";
import { getLanguageByExtension, LanguageInfo } from "./languages";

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

const DEFAULT_EXCLUDES = [
  "node_modules",
  ".git",
  "dist",
  "build",
  ".next",
  "__pycache__",
  ".venv",
  "venv",
  "vendor",
  "target",
  ".idea",
  ".vscode",
  "coverage",
  ".nyc_output",
  ".cache",
  ".turbo",
  ".parcel-cache",
];

const BINARY_EXTENSIONS = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".bmp", ".ico", ".svg",
  ".woff", ".woff2", ".ttf", ".eot", ".otf",
  ".zip", ".tar", ".gz", ".bz2", ".7z", ".rar",
  ".pdf", ".doc", ".docx", ".xls", ".xlsx",
  ".exe", ".dll", ".so", ".dylib", ".o",
  ".mp3", ".mp4", ".avi", ".mov", ".wav",
  ".pyc", ".class", ".jar",
  ".lock",
]);

function isBinary(filePath: string): boolean {
  const ext = path.extname(filePath).toLowerCase();
  return BINARY_EXTENSIONS.has(ext);
}

function countLines(content: string, lang: LanguageInfo | undefined): { lines: number; codeLines: number; blankLines: number; commentLines: number } {
  const rawLines = content.split("\n");
  const lines = rawLines.length;
  let blankLines = 0;
  let commentLines = 0;
  let codeLines = 0;
  let inBlockComment = false;

  for (const line of rawLines) {
    const trimmed = line.trim();

    if (trimmed === "") {
      blankLines++;
      continue;
    }

    if (!lang) {
      codeLines++;
      continue;
    }

    if (inBlockComment) {
      commentLines++;
      if (lang.blockCommentEnd && trimmed.includes(lang.blockCommentEnd)) {
        inBlockComment = false;
      }
      continue;
    }

    if (lang.blockCommentStart && trimmed.startsWith(lang.blockCommentStart)) {
      commentLines++;
      if (lang.blockCommentEnd && !trimmed.includes(lang.blockCommentEnd)) {
        inBlockComment = true;
      }
      continue;
    }

    if (lang.lineComment && trimmed.startsWith(lang.lineComment)) {
      commentLines++;
      continue;
    }

    codeLines++;
  }

  return { lines, codeLines, blankLines, commentLines };
}

export function scanDirectory(dir: string, excludePatterns: string[] = []): FileInfo[] {
  const allExcludes = [...DEFAULT_EXCLUDES, ...excludePatterns];
  const results: FileInfo[] = [];
  const baseDir = path.resolve(dir);

  function walk(currentDir: string): void {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);

      if (allExcludes.some(ex => entry.name === ex || entry.name.match(new RegExp(`^${ex.replace(/\*/g, ".*")}$`)))) {
        continue;
      }

      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        if (isBinary(fullPath)) continue;

        const ext = path.extname(fullPath);
        const lang = getLanguageByExtension(ext);
        const relativePath = path.relative(baseDir, fullPath);

        let content: string;
        try {
          content = fs.readFileSync(fullPath, "utf-8");
        } catch {
          continue;
        }

        const stat = fs.statSync(fullPath);
        const { lines, codeLines, blankLines, commentLines } = countLines(content, lang);

        results.push({
          filePath: fullPath,
          relativePath,
          extension: ext,
          language: lang,
          size: stat.size,
          lines,
          codeLines,
          blankLines,
          commentLines,
        });
      }
    }
  }

  walk(baseDir);
  return results;
}
