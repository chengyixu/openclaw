import * as fs from "fs";
import * as path from "path";
import { MdlintConfig } from "./types";
import { lintFile, findMarkdownFiles } from "./linter";
import { formatResults } from "./formatter";

export function watchFiles(
  target: string,
  config: MdlintConfig,
  json: boolean
): void {
  const resolved = path.resolve(target);
  const stat = fs.statSync(resolved);

  console.log(`\x1b[36mWatching ${resolved} for changes...\x1b[0m`);
  console.log(`\x1b[2mPress Ctrl+C to stop\x1b[0m\n`);

  if (stat.isFile()) {
    watchSingleFile(resolved, config, json);
  } else if (stat.isDirectory()) {
    watchDirectory(resolved, config, json);
  }
}

function watchSingleFile(
  filePath: string,
  config: MdlintConfig,
  json: boolean
): void {
  // Initial lint
  runLint(filePath, config, json);

  fs.watch(filePath, { persistent: true }, (eventType) => {
    if (eventType === "change") {
      console.log(`\x1b[2m--- File changed: ${path.basename(filePath)} ---\x1b[0m`);
      runLint(filePath, config, json);
    }
  });
}

function watchDirectory(
  dir: string,
  config: MdlintConfig,
  json: boolean
): void {
  // Initial lint of all files
  const files = findMarkdownFiles(dir);
  for (const file of files) {
    runLint(file, config, json);
  }

  fs.watch(dir, { recursive: true, persistent: true }, (eventType, filename) => {
    if (!filename || !filename.endsWith(".md")) return;
    if (eventType !== "change") return;

    const fullPath = path.join(dir, filename);
    if (!fs.existsSync(fullPath)) return;

    console.log(`\x1b[2m--- File changed: ${filename} ---\x1b[0m`);
    runLint(fullPath, config, json);
  });
}

function runLint(
  filePath: string,
  config: MdlintConfig,
  json: boolean
): void {
  try {
    const result = lintFile(filePath, config);
    const output = formatResults([result], json);
    if (output.trim()) {
      console.log(output);
    }
  } catch (err) {
    console.error(`Error linting ${filePath}: ${(err as Error).message}`);
  }
}
