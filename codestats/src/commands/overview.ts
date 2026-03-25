import chalk from "chalk";
import Table from "cli-table3";
import { FileInfo, scanDirectory } from "../scanner";

export interface OverviewResult {
  totalFiles: number;
  totalLines: number;
  totalCodeLines: number;
  totalBlankLines: number;
  totalCommentLines: number;
  totalSize: number;
  languages: {
    name: string;
    files: number;
    lines: number;
    codeLines: number;
    blankLines: number;
    commentLines: number;
    percentage: number;
  }[];
}

export function computeOverview(dir: string, excludes: string[], filterLang?: string): OverviewResult {
  let files = scanDirectory(dir, excludes);

  if (filterLang) {
    const lower = filterLang.toLowerCase();
    files = files.filter(f => f.language && f.language.name.toLowerCase() === lower);
  }

  const langMap = new Map<string, { files: number; lines: number; codeLines: number; blankLines: number; commentLines: number }>();

  let totalFiles = 0;
  let totalLines = 0;
  let totalCodeLines = 0;
  let totalBlankLines = 0;
  let totalCommentLines = 0;
  let totalSize = 0;

  for (const f of files) {
    totalFiles++;
    totalLines += f.lines;
    totalCodeLines += f.codeLines;
    totalBlankLines += f.blankLines;
    totalCommentLines += f.commentLines;
    totalSize += f.size;

    const langName = f.language?.name || "Other";
    const entry = langMap.get(langName) || { files: 0, lines: 0, codeLines: 0, blankLines: 0, commentLines: 0 };
    entry.files++;
    entry.lines += f.lines;
    entry.codeLines += f.codeLines;
    entry.blankLines += f.blankLines;
    entry.commentLines += f.commentLines;
    langMap.set(langName, entry);
  }

  const languages = Array.from(langMap.entries())
    .map(([name, data]) => ({
      name,
      ...data,
      percentage: totalCodeLines > 0 ? (data.codeLines / totalCodeLines) * 100 : 0,
    }))
    .sort((a, b) => b.codeLines - a.codeLines);

  return { totalFiles, totalLines, totalCodeLines, totalBlankLines, totalCommentLines, totalSize, languages };
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function makeBar(pct: number, width: number = 20): string {
  const filled = Math.round((pct / 100) * width);
  return chalk.cyan("\u2588".repeat(filled)) + chalk.gray("\u2591".repeat(width - filled));
}

export function printOverview(result: OverviewResult): void {
  console.log();
  console.log(chalk.bold.white("  Codebase Overview"));
  console.log(chalk.gray("  " + "\u2500".repeat(50)));
  console.log();
  console.log(`  ${chalk.gray("Files:")}        ${chalk.white.bold(result.totalFiles.toLocaleString())}`);
  console.log(`  ${chalk.gray("Lines:")}        ${chalk.white.bold(result.totalLines.toLocaleString())}`);
  console.log(`  ${chalk.gray("Code:")}         ${chalk.green.bold(result.totalCodeLines.toLocaleString())}`);
  console.log(`  ${chalk.gray("Comments:")}     ${chalk.yellow.bold(result.totalCommentLines.toLocaleString())}`);
  console.log(`  ${chalk.gray("Blank:")}        ${chalk.gray(result.totalBlankLines.toLocaleString())}`);
  console.log(`  ${chalk.gray("Size:")}         ${chalk.white(formatSize(result.totalSize))}`);
  console.log();

  if (result.languages.length === 0) {
    console.log(chalk.yellow("  No recognized source files found."));
    return;
  }

  const table = new Table({
    head: [
      chalk.gray("Language"),
      chalk.gray("Files"),
      chalk.gray("Code"),
      chalk.gray("Comments"),
      chalk.gray("Blank"),
      chalk.gray("%"),
      chalk.gray(""),
    ],
    style: { head: [], border: ["gray"] },
    colAligns: ["left", "right", "right", "right", "right", "right", "left"],
  });

  for (const lang of result.languages) {
    table.push([
      chalk.white.bold(lang.name),
      lang.files.toLocaleString(),
      chalk.green(lang.codeLines.toLocaleString()),
      chalk.yellow(lang.commentLines.toLocaleString()),
      chalk.gray(lang.blankLines.toLocaleString()),
      lang.percentage.toFixed(1) + "%",
      makeBar(lang.percentage),
    ]);
  }

  console.log(table.toString());
  console.log();
}
