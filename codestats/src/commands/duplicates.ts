import * as fs from "fs";
import * as crypto from "crypto";
import chalk from "chalk";
import Table from "cli-table3";
import { scanDirectory } from "../scanner";

export interface DuplicateGroup {
  hash: string;
  lineCount: number;
  block: string;
  occurrences: { file: string; startLine: number }[];
}

function hashBlock(lines: string[]): string {
  const normalized = lines.map(l => l.trim()).join("\n");
  return crypto.createHash("md5").update(normalized).digest("hex");
}

export function findDuplicates(dir: string, excludes: string[], minLines: number = 6): DuplicateGroup[] {
  const files = scanDirectory(dir, excludes);
  const codeFiles = files.filter(f => f.language && f.codeLines > 0);

  const blockMap = new Map<string, { block: string; occurrences: { file: string; startLine: number }[] }>();

  for (const file of codeFiles) {
    let content: string;
    try {
      content = fs.readFileSync(file.filePath, "utf-8");
    } catch {
      continue;
    }

    const lines = content.split("\n");

    // Sliding window approach
    for (let i = 0; i <= lines.length - minLines; i++) {
      const window = lines.slice(i, i + minLines);

      // Skip blocks that are mostly blank/trivial
      const nonBlank = window.filter(l => l.trim().length > 2);
      if (nonBlank.length < minLines * 0.6) continue;

      const hash = hashBlock(window);

      if (!blockMap.has(hash)) {
        blockMap.set(hash, {
          block: window.join("\n"),
          occurrences: [{ file: file.relativePath, startLine: i + 1 }],
        });
      } else {
        const entry = blockMap.get(hash)!;
        // Don't add overlapping occurrences from same file
        const last = entry.occurrences[entry.occurrences.length - 1];
        if (last.file === file.relativePath && Math.abs(last.startLine - (i + 1)) < minLines) {
          continue;
        }
        entry.occurrences.push({ file: file.relativePath, startLine: i + 1 });
      }
    }
  }

  const duplicates: DuplicateGroup[] = [];
  for (const [hash, data] of blockMap.entries()) {
    if (data.occurrences.length >= 2) {
      duplicates.push({
        hash,
        lineCount: minLines,
        block: data.block,
        occurrences: data.occurrences,
      });
    }
  }

  // Sort by number of occurrences descending
  return duplicates.sort((a, b) => b.occurrences.length - a.occurrences.length);
}

export function printDuplicates(results: DuplicateGroup[], limit: number = 15): void {
  console.log();
  console.log(chalk.bold.white("  Duplicate Code Detection"));
  console.log(chalk.gray("  " + "\u2500".repeat(50)));
  console.log();

  if (results.length === 0) {
    console.log(chalk.green("  No significant duplicate code blocks found."));
    console.log();
    return;
  }

  console.log(`  ${chalk.gray("Duplicate groups found:")} ${chalk.white.bold(results.length.toLocaleString())}`);
  console.log();

  const top = results.slice(0, limit);

  for (let i = 0; i < top.length; i++) {
    const dup = top[i];
    console.log(chalk.yellow.bold(`  Group ${i + 1}`) + chalk.gray(` (${dup.occurrences.length} occurrences, ${dup.lineCount} lines)`));

    for (const occ of dup.occurrences.slice(0, 5)) {
      console.log(`    ${chalk.cyan(occ.file)}${chalk.gray(":")}${chalk.white(occ.startLine.toString())}`);
    }
    if (dup.occurrences.length > 5) {
      console.log(chalk.gray(`    ... and ${dup.occurrences.length - 5} more`));
    }

    // Show a preview of the block
    const preview = dup.block.split("\n").slice(0, 4).map(l => chalk.gray("    | " + l)).join("\n");
    console.log(preview);
    console.log();
  }

  if (results.length > limit) {
    console.log(chalk.gray(`  Showing ${limit} of ${results.length} groups. Use --json for full output.`));
  }
  console.log();
}
