#!/usr/bin/env node

import { git, gitSafe, getCurrentBranch, isGitRepo, parseStashList } from "./git";
import {
  addStashMeta,
  findByName,
  searchByName,
  removeByName,
  toggleStar,
  getStarred,
  cleanOlderThan,
  getAllForRepo,
} from "./metadata";
import {
  formatStashEntry,
  formatMetaEntry,
  success,
  error,
  info,
  warn,
  header,
} from "./format";
import { execSync } from "child_process";

function getRepoPath(): string {
  return git("rev-parse --show-toplevel");
}

function resolveStashRef(name: string, repoPath: string): string | null {
  // First try exact name match in metadata
  const meta = findByName(name, repoPath);
  if (meta) {
    // Find the stash entry by hash
    const stashes = parseStashList();
    const match = stashes.find((s) => s.hash === meta.hash);
    if (match) return match.ref;

    // Hash not found in stash list — try matching by message
    const msgMatch = stashes.find((s) =>
      s.message.toLowerCase().includes(name.toLowerCase())
    );
    if (msgMatch) return msgMatch.ref;
  }

  // Try partial name match in metadata
  const partials = searchByName(name, repoPath);
  if (partials.length === 1) {
    const stashes = parseStashList();
    const match = stashes.find((s) => s.hash === partials[0].hash);
    if (match) return match.ref;
  }

  // Try direct stash ref (e.g. "stash@{0}" or just "0")
  if (/^stash@\{\d+\}$/.test(name)) return name;
  if (/^\d+$/.test(name)) return `stash@{${name}}`;

  // Try searching git stash messages
  const stashes = parseStashList();
  const byMsg = stashes.filter((s) =>
    s.message.toLowerCase().includes(name.toLowerCase())
  );
  if (byMsg.length === 1) return byMsg[0].ref;
  if (byMsg.length > 1) {
    warn(`Multiple stashes match "${name}":`);
    byMsg.forEach((s) => {
      const meta = getAllForRepo(repoPath).find((m) => m.hash === s.hash);
      console.log(formatStashEntry(s, meta));
    });
    return null;
  }

  return null;
}

// ─── Commands ──────────────────────────────────────────────

function cmdSave(args: string[]): void {
  const repoPath = getRepoPath();
  const name = args.join(" ");
  if (!name) {
    error("Please provide a name: gitstash save \"my feature\"");
    process.exit(1);
  }

  // Check for existing name
  const existing = findByName(name, repoPath);
  if (existing) {
    error(`A stash named "${name}" already exists. Use a different name.`);
    process.exit(1);
  }

  const branch = getCurrentBranch();

  // Create the stash with the name as message
  try {
    git(`stash push -m "${name}"`);
  } catch (err: any) {
    if (err.message?.includes("No local changes")) {
      warn("No local changes to stash.");
      return;
    }
    throw err;
  }

  // Get the hash of the newly created stash
  const hash = git("rev-parse stash@{0}");
  addStashMeta(name, hash, branch, repoPath);
  success(`Stashed as "${name}" on branch ${branch}`);
}

function cmdList(_args: string[]): void {
  const repoPath = getRepoPath();
  const stashes = parseStashList();
  const metas = getAllForRepo(repoPath);

  if (stashes.length === 0) {
    info("No stashes found.");
    return;
  }

  header(`Stashes (${stashes.length})`);
  console.log();

  for (const stash of stashes) {
    const meta = metas.find((m) => m.hash === stash.hash);
    console.log(formatStashEntry(stash, meta));
    console.log();
  }
}

function cmdSearch(args: string[]): void {
  const repoPath = getRepoPath();
  const query = args.join(" ");
  if (!query) {
    error("Please provide a search query: gitstash search \"auth\"");
    process.exit(1);
  }

  // Search in metadata
  const metaResults = searchByName(query, repoPath);

  // Also search in git stash messages
  const stashes = parseStashList();
  const msgResults = stashes.filter(
    (s) =>
      s.message.toLowerCase().includes(query.toLowerCase()) &&
      !metaResults.some((m) => m.hash === s.hash)
  );

  const total = metaResults.length + msgResults.length;
  if (total === 0) {
    info(`No stashes matching "${query}".`);
    return;
  }

  header(`Search results for "${query}" (${total})`);
  console.log();

  for (const meta of metaResults) {
    const stash = stashes.find((s) => s.hash === meta.hash);
    if (stash) {
      console.log(formatStashEntry(stash, meta));
    } else {
      console.log(formatMetaEntry(meta));
    }
    console.log();
  }

  for (const stash of msgResults) {
    console.log(formatStashEntry(stash));
    console.log();
  }
}

function cmdApply(args: string[]): void {
  const repoPath = getRepoPath();
  const name = args.join(" ");
  if (!name) {
    error("Please provide a stash name: gitstash apply \"my feature\"");
    process.exit(1);
  }

  const ref = resolveStashRef(name, repoPath);
  if (!ref) {
    error(`Stash "${name}" not found.`);
    process.exit(1);
  }

  git(`stash apply ${ref}`);
  success(`Applied stash "${name}" (${ref})`);
}

function cmdPop(args: string[]): void {
  const repoPath = getRepoPath();
  const name = args.join(" ");
  if (!name) {
    error("Please provide a stash name: gitstash pop \"my feature\"");
    process.exit(1);
  }

  const ref = resolveStashRef(name, repoPath);
  if (!ref) {
    error(`Stash "${name}" not found.`);
    process.exit(1);
  }

  git(`stash pop ${ref}`);
  removeByName(name, repoPath);
  success(`Popped stash "${name}" (${ref})`);
}

function cmdShow(args: string[]): void {
  const repoPath = getRepoPath();
  const name = args.join(" ");
  if (!name) {
    error("Please provide a stash name: gitstash show \"my feature\"");
    process.exit(1);
  }

  const ref = resolveStashRef(name, repoPath);
  if (!ref) {
    error(`Stash "${name}" not found.`);
    process.exit(1);
  }

  header(`Diff for "${name}" (${ref})`);
  console.log();
  const diff = git(`stash show -p ${ref}`);
  console.log(diff);
}

function cmdDrop(args: string[]): void {
  const repoPath = getRepoPath();
  const name = args.join(" ");
  if (!name) {
    error("Please provide a stash name: gitstash drop \"my feature\"");
    process.exit(1);
  }

  const ref = resolveStashRef(name, repoPath);
  if (!ref) {
    error(`Stash "${name}" not found.`);
    process.exit(1);
  }

  git(`stash drop ${ref}`);
  removeByName(name, repoPath);
  success(`Dropped stash "${name}" (${ref})`);
}

function cmdExport(args: string[]): void {
  const repoPath = getRepoPath();
  const name = args.join(" ");
  if (!name) {
    error("Please provide a stash name: gitstash export \"my feature\" > patch.diff");
    process.exit(1);
  }

  const ref = resolveStashRef(name, repoPath);
  if (!ref) {
    error(`Stash "${name}" not found.`);
    process.exit(1);
  }

  const diff = git(`stash show -p ${ref}`);
  // Output raw diff to stdout for piping
  process.stdout.write(diff + "\n");
}

function cmdStar(args: string[]): void {
  const repoPath = getRepoPath();
  const name = args.join(" ");
  if (!name) {
    error("Please provide a stash name: gitstash star \"my feature\"");
    process.exit(1);
  }

  const toggled = toggleStar(name, repoPath);
  if (!toggled) {
    // Try partial match
    const results = searchByName(name, repoPath);
    if (results.length === 1) {
      toggleStar(results[0].name, repoPath);
      const state = findByName(results[0].name, repoPath)?.starred
        ? "starred"
        : "unstarred";
      success(`${state === "starred" ? "Starred" : "Unstarred"} "${results[0].name}"`);
      return;
    }
    error(`Stash "${name}" not found in metadata. Save it with gitstash save first.`);
    process.exit(1);
  }

  const meta = findByName(name, repoPath);
  const state = meta?.starred ? "Starred" : "Unstarred";
  success(`${state} "${name}"`);
}

function cmdStarred(_args: string[]): void {
  const repoPath = getRepoPath();
  const starred = getStarred(repoPath);

  if (starred.length === 0) {
    info("No starred stashes.");
    return;
  }

  header(`Starred stashes (${starred.length})`);
  console.log();

  starred.forEach((meta, i) => {
    console.log(formatMetaEntry(meta, i));
    console.log();
  });
}

function cmdClean(args: string[]): void {
  const repoPath = getRepoPath();
  let days = 30;

  const olderIdx = args.indexOf("--older-than");
  if (olderIdx !== -1 && args[olderIdx + 1]) {
    const val = args[olderIdx + 1];
    const match = val.match(/^(\d+)d$/);
    if (match) {
      days = parseInt(match[1], 10);
    } else {
      error("Invalid format. Use --older-than 30d");
      process.exit(1);
    }
  }

  // Clean from metadata
  const removedNames = cleanOlderThan(days, repoPath);

  // Also try to drop matching stashes from git
  const stashes = parseStashList();
  let droppedCount = 0;

  // Drop in reverse order to avoid index shifting
  for (let i = stashes.length - 1; i >= 0; i--) {
    const stash = stashes[i];
    const stashDate = new Date(stash.date).getTime();
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;

    if (stashDate < cutoff) {
      // Check if it's starred
      const meta = getAllForRepo(repoPath).find((m) => m.hash === stash.hash);
      if (meta?.starred) continue;

      gitSafe(`stash drop stash@{${stash.index}}`);
      droppedCount++;
    }
  }

  if (droppedCount === 0 && removedNames.length === 0) {
    info(`No stashes older than ${days} days found.`);
  } else {
    success(
      `Cleaned ${droppedCount} stash(es) older than ${days} days. Starred stashes preserved.`
    );
    if (removedNames.length > 0) {
      removedNames.forEach((n) => info(`  Removed metadata: ${n}`));
    }
  }
}

function cmdHelp(): void {
  console.log(`
  ${"\x1b[1m"}gitstash${"\x1b[0m"} - Better git stash management with names and search

  ${"\x1b[1m"}USAGE${"\x1b[0m"}
    gitstash <command> [options]

  ${"\x1b[1m"}COMMANDS${"\x1b[0m"}
    save <name>              Save current changes with a descriptive name
    list                     List all stashes with names, dates, branch
    search <query>           Find stashes by name or message
    apply <name>             Apply a stash by name (keeps stash)
    pop <name>               Apply and remove a stash by name
    show <name>              Preview stash diff without applying
    drop <name>              Delete a stash by name
    export <name>            Output stash diff to stdout (pipe to file)
    star <name>              Toggle star/favorite on a stash
    starred                  List all starred stashes
    clean [--older-than Nd]  Remove stashes older than N days (default: 30)
    help                     Show this help message
    version                  Show version

  ${"\x1b[1m"}EXAMPLES${"\x1b[0m"}
    gitstash save "wip auth flow"
    gitstash list
    gitstash search "auth"
    gitstash apply "wip auth flow"
    gitstash show "wip auth flow"
    gitstash drop "wip auth flow"
    gitstash export "wip auth" > patch.diff
    gitstash star "wip auth"
    gitstash clean --older-than 30d

  ${"\x1b[1m"}NOTES${"\x1b[0m"}
    - Stash names are per-repository
    - You can use stash index (0, 1, 2) or stash@{N} as name
    - Starred stashes are protected from clean
    - Metadata stored in ~/.gitstash/metadata.json
`);
}

function cmdVersion(): void {
  try {
    const pkg = require("../package.json");
    console.log(`gitstash v${pkg.version}`);
  } catch {
    console.log("gitstash v1.0.0");
  }
}

// ─── Main ──────────────────────────────────────────────────

function main(): void {
  const args = process.argv.slice(2);
  const command = args[0];
  const commandArgs = args.slice(1);

  if (!command || command === "help" || command === "--help" || command === "-h") {
    cmdHelp();
    return;
  }

  if (command === "version" || command === "--version" || command === "-v") {
    cmdVersion();
    return;
  }

  // All other commands require a git repo
  if (!isGitRepo()) {
    error("Not a git repository. Run this from inside a git project.");
    process.exit(1);
  }

  const commands: Record<string, (args: string[]) => void> = {
    save: cmdSave,
    list: cmdList,
    ls: cmdList,
    search: cmdSearch,
    find: cmdSearch,
    apply: cmdApply,
    pop: cmdPop,
    show: cmdShow,
    preview: cmdShow,
    diff: cmdShow,
    drop: cmdDrop,
    rm: cmdDrop,
    remove: cmdDrop,
    delete: cmdDrop,
    export: cmdExport,
    patch: cmdExport,
    star: cmdStar,
    favorite: cmdStar,
    fav: cmdStar,
    starred: cmdStarred,
    favorites: cmdStarred,
    clean: cmdClean,
    prune: cmdClean,
  };

  const handler = commands[command];
  if (!handler) {
    error(`Unknown command: ${command}`);
    info("Run gitstash help for usage.");
    process.exit(1);
  }

  try {
    handler(commandArgs);
  } catch (err: any) {
    error(err.message || String(err));
    process.exit(1);
  }
}

main();
