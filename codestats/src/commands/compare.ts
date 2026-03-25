import { execSync } from "child_process";
import * as path from "path";
import chalk from "chalk";
import Table from "cli-table3";
import { getLanguageByExtension } from "../languages";

export interface CompareResult {
  range: string;
  totalInsertions: number;
  totalDeletions: number;
  filesChanged: number;
  commits: number;
  fileChanges: {
    file: string;
    language: string;
    insertions: number;
    deletions: number;
    status: string;
  }[];
  languageSummary: {
    language: string;
    insertions: number;
    deletions: number;
    files: number;
  }[];
}

export function compareBranches(dir: string, range: string): CompareResult {
  try {
    execSync("git rev-parse --is-inside-work-tree", { cwd: dir, stdio: "pipe" });
  } catch {
    return {
      range,
      totalInsertions: 0,
      totalDeletions: 0,
      filesChanged: 0,
      commits: 0,
      fileChanges: [],
      languageSummary: [],
    };
  }

  // Get commit count
  let commits = 0;
  try {
    const countOutput = execSync(`git rev-list --count ${range}`, { cwd: dir, encoding: "utf-8" }).trim();
    commits = parseInt(countOutput) || 0;
  } catch {
    // range may be invalid
  }

  // Get diff stats
  const fileChanges: CompareResult["fileChanges"] = [];
  try {
    const diffOutput = execSync(`git diff --numstat ${range}`, { cwd: dir, encoding: "utf-8" });
    const lines = diffOutput.trim().split("\n").filter(l => l.trim());

    for (const line of lines) {
      const parts = line.split("\t");
      if (parts.length < 3) continue;

      const insertions = parts[0] === "-" ? 0 : parseInt(parts[0]) || 0;
      const deletions = parts[1] === "-" ? 0 : parseInt(parts[1]) || 0;
      const file = parts[2];

      const ext = path.extname(file);
      const lang = getLanguageByExtension(ext);

      // Determine status
      let status = "modified";
      if (insertions > 0 && deletions === 0) status = "added";
      if (insertions === 0 && deletions > 0) status = "deleted";

      fileChanges.push({
        file,
        language: lang?.name || "Other",
        insertions,
        deletions,
        status,
      });
    }
  } catch {
    // diff failed
  }

  // Check for renamed/added/deleted files
  try {
    const statusOutput = execSync(`git diff --name-status ${range}`, { cwd: dir, encoding: "utf-8" });
    const statusLines = statusOutput.trim().split("\n").filter(l => l.trim());

    for (const line of statusLines) {
      const parts = line.split("\t");
      if (parts.length < 2) continue;
      const status = parts[0];
      const file = parts[parts.length - 1];

      const existing = fileChanges.find(f => f.file === file);
      if (existing) {
        if (status.startsWith("A")) existing.status = "added";
        else if (status.startsWith("D")) existing.status = "deleted";
        else if (status.startsWith("R")) existing.status = "renamed";
      }
    }
  } catch {
    // ignore
  }

  // Build language summary
  const langMap = new Map<string, { insertions: number; deletions: number; files: number }>();
  for (const fc of fileChanges) {
    const entry = langMap.get(fc.language) || { insertions: 0, deletions: 0, files: 0 };
    entry.insertions += fc.insertions;
    entry.deletions += fc.deletions;
    entry.files++;
    langMap.set(fc.language, entry);
  }

  const languageSummary = Array.from(langMap.entries())
    .map(([language, data]) => ({ language, ...data }))
    .sort((a, b) => (b.insertions + b.deletions) - (a.insertions + a.deletions));

  const totalInsertions = fileChanges.reduce((s, f) => s + f.insertions, 0);
  const totalDeletions = fileChanges.reduce((s, f) => s + f.deletions, 0);

  return {
    range,
    totalInsertions,
    totalDeletions,
    filesChanged: fileChanges.length,
    commits,
    fileChanges: fileChanges.sort((a, b) => (b.insertions + b.deletions) - (a.insertions + a.deletions)),
    languageSummary,
  };
}

function statusIcon(status: string): string {
  switch (status) {
    case "added": return chalk.green("A");
    case "deleted": return chalk.red("D");
    case "renamed": return chalk.blue("R");
    default: return chalk.yellow("M");
  }
}

export function printCompare(result: CompareResult): void {
  console.log();
  console.log(chalk.bold.white(`  Branch Comparison: ${result.range}`));
  console.log(chalk.gray("  " + "\u2500".repeat(50)));
  console.log();

  if (result.fileChanges.length === 0) {
    console.log(chalk.yellow("  No changes found. Is the range valid?"));
    console.log();
    return;
  }

  console.log(`  ${chalk.gray("Commits:")}        ${chalk.white.bold(result.commits.toLocaleString())}`);
  console.log(`  ${chalk.gray("Files changed:")}  ${chalk.white.bold(result.filesChanged.toLocaleString())}`);
  console.log(`  ${chalk.gray("Insertions:")}     ${chalk.green.bold("+" + result.totalInsertions.toLocaleString())}`);
  console.log(`  ${chalk.gray("Deletions:")}      ${chalk.red.bold("-" + result.totalDeletions.toLocaleString())}`);
  console.log(`  ${chalk.gray("Net:")}            ${chalk.white.bold((result.totalInsertions - result.totalDeletions).toLocaleString())}`);
  console.log();

  // Language breakdown
  if (result.languageSummary.length > 0) {
    console.log(chalk.bold.white("  By Language:"));
    const langTable = new Table({
      head: [chalk.gray("Language"), chalk.gray("Files"), chalk.gray("Insertions"), chalk.gray("Deletions"), chalk.gray("Net")],
      style: { head: [], border: ["gray"] },
      colAligns: ["left", "right", "right", "right", "right"],
    });

    for (const lang of result.languageSummary) {
      langTable.push([
        lang.language,
        lang.files.toString(),
        chalk.green("+" + lang.insertions.toLocaleString()),
        chalk.red("-" + lang.deletions.toLocaleString()),
        (lang.insertions - lang.deletions).toLocaleString(),
      ]);
    }
    console.log(langTable.toString());
    console.log();
  }

  // Top changed files
  console.log(chalk.bold.white("  Top Changed Files:"));
  const top = result.fileChanges.slice(0, 20);
  for (const fc of top) {
    const total = fc.insertions + fc.deletions;
    const addBar = chalk.green("+".repeat(Math.min(Math.ceil(fc.insertions / 20), 25)));
    const delBar = chalk.red("-".repeat(Math.min(Math.ceil(fc.deletions / 20), 25)));

    console.log(
      `  ${statusIcon(fc.status)} ${chalk.white(fc.file)} ` +
      `${chalk.green("+" + fc.insertions)} ${chalk.red("-" + fc.deletions)} ` +
      `${addBar}${delBar}`
    );
  }

  if (result.fileChanges.length > 20) {
    console.log(chalk.gray(`  ... and ${result.fileChanges.length - 20} more files`));
  }
  console.log();
}
