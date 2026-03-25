#!/usr/bin/env node
"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const child_process_1 = require("child_process");
const path = __importStar(require("path"));
const fs = __importStar(require("fs"));
// ── Helpers ──────────────────────────────────────────────────────────
function run(cmd, cwd) {
    try {
        return (0, child_process_1.execSync)(cmd, {
            cwd: cwd || process.cwd(),
            encoding: "utf-8",
            maxBuffer: 50 * 1024 * 1024,
            stdio: ["pipe", "pipe", "pipe"],
        }).trim();
    }
    catch {
        return "";
    }
}
function isGitRepo() {
    return run("git rev-parse --is-inside-work-tree") === "true";
}
function getGitDir() {
    return run("git rev-parse --git-dir");
}
function getDefaultBranch() {
    // Try to detect the default branch
    const remote = run("git remote");
    if (remote) {
        const head = run(`git symbolic-ref refs/remotes/${remote.split("\n")[0]}/HEAD 2>/dev/null`);
        if (head) {
            return head.replace(/^refs\/remotes\/[^/]+\//, "");
        }
    }
    // Fallback: check if main or master exists
    const branches = run("git branch --list main master");
    if (branches.includes("main"))
        return "main";
    if (branches.includes("master"))
        return "master";
    return "main";
}
function formatBytes(bytes) {
    if (bytes === 0)
        return "0 B";
    const units = ["B", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    const val = bytes / Math.pow(1024, i);
    return `${val.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}
function daysAgo(dateStr) {
    const date = new Date(dateStr);
    const now = new Date();
    return Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));
}
const COLORS = {
    reset: "\x1b[0m",
    bold: "\x1b[1m",
    dim: "\x1b[2m",
    red: "\x1b[31m",
    green: "\x1b[32m",
    yellow: "\x1b[33m",
    blue: "\x1b[34m",
    magenta: "\x1b[35m",
    cyan: "\x1b[36m",
    white: "\x1b[37m",
};
function c(color, text) {
    if (jsonMode)
        return text;
    return `${COLORS[color]}${text}${COLORS.reset}`;
}
function header(title) {
    if (jsonMode)
        return;
    console.log();
    console.log(c("bold", c("cyan", `=== ${title} ===`)));
    console.log();
}
function cmdLarge() {
    header("Top 20 Largest Blobs in History");
    // Get all blob objects with sizes using rev-list
    const allObjects = run("git rev-list --objects --all");
    if (!allObjects) {
        console.log("No objects found.");
        return [];
    }
    // Get blob sizes using cat-file --batch-check
    const objectLines = allObjects.split("\n").filter(Boolean);
    // Build a map of hash -> path
    const hashToPath = {};
    for (const line of objectLines) {
        const parts = line.split(" ");
        if (parts.length >= 2) {
            hashToPath[parts[0]] = parts.slice(1).join(" ");
        }
    }
    // Get sizes for all objects
    const hashes = objectLines.map((l) => l.split(" ")[0]).join("\n");
    const sizeOutput = run(`echo "${hashes}" | git cat-file --batch-check='%(objecttype) %(objectname) %(objectsize)'`);
    if (!sizeOutput) {
        console.log("Could not determine object sizes.");
        return [];
    }
    const blobs = [];
    for (const line of sizeOutput.split("\n")) {
        const parts = line.split(" ");
        if (parts[0] === "blob" && parts.length >= 3) {
            const hash = parts[1];
            const size = parseInt(parts[2], 10);
            const filePath = hashToPath[hash] || "(unknown)";
            blobs.push({ hash, size, sizeFormatted: formatBytes(size), path: filePath });
        }
    }
    // Sort by size descending, take top 20
    blobs.sort((a, b) => b.size - a.size);
    const top = blobs.slice(0, 20);
    if (jsonMode)
        return top;
    if (top.length === 0) {
        console.log("No blobs found.");
        return top;
    }
    // Table output
    const maxPathLen = Math.min(60, Math.max(...top.map((f) => f.path.length)));
    console.log(`  ${c("bold", "Size".padEnd(12))}  ${c("bold", "Hash".padEnd(12))}  ${c("bold", "Path")}`);
    console.log(`  ${"─".repeat(12)}  ${"─".repeat(12)}  ${"─".repeat(maxPathLen)}`);
    for (const file of top) {
        const sizeColor = file.size > 10 * 1024 * 1024 ? "red" : file.size > 1024 * 1024 ? "yellow" : "green";
        console.log(`  ${c(sizeColor, file.sizeFormatted.padEnd(12))}  ${c("dim", file.hash.slice(0, 12))}  ${file.path}`);
    }
    const totalWaste = top.reduce((sum, f) => sum + f.size, 0);
    console.log();
    console.log(`  Total (top 20): ${c("bold", formatBytes(totalWaste))}`);
    return top;
}
function cmdBranches(thresholdDays = 30) {
    header(`Stale Branches (>${thresholdDays} days inactive)`);
    const branchData = run(`git for-each-ref --sort=-committerdate --format='%(refname:short)|%(committerdate:iso8601)|%(authorname)' refs/heads/ refs/remotes/`);
    if (!branchData) {
        console.log("No branches found.");
        return [];
    }
    const stale = [];
    for (const line of branchData.split("\n").filter(Boolean)) {
        const [name, date, author] = line.split("|");
        if (!name || !date)
            continue;
        // Skip HEAD pointers
        if (name.includes("/HEAD"))
            continue;
        const days = daysAgo(date);
        if (days >= thresholdDays) {
            stale.push({
                name,
                lastCommitDate: date.split(" ")[0],
                daysInactive: days,
                author: author || "unknown",
                isRemote: name.includes("/"),
            });
        }
    }
    stale.sort((a, b) => b.daysInactive - a.daysInactive);
    if (jsonMode)
        return stale;
    if (stale.length === 0) {
        console.log(c("green", "  No stale branches found!"));
        return stale;
    }
    console.log(`  ${c("bold", "Days".padEnd(8))}  ${c("bold", "Type".padEnd(8))}  ${c("bold", "Author".padEnd(20))}  ${c("bold", "Branch")}`);
    console.log(`  ${"─".repeat(8)}  ${"─".repeat(8)}  ${"─".repeat(20)}  ${"─".repeat(40)}`);
    for (const b of stale) {
        const daysColor = b.daysInactive > 180 ? "red" : b.daysInactive > 90 ? "yellow" : "white";
        const typeLabel = b.isRemote ? c("blue", "remote") : c("magenta", "local ");
        console.log(`  ${c(daysColor, String(b.daysInactive).padEnd(8))}  ${typeLabel.padEnd(8)}  ${c("dim", b.author.padEnd(20))}  ${b.name}`);
    }
    console.log();
    console.log(`  Found ${c("bold", String(stale.length))} stale branches.`);
    return stale;
}
function cmdSize() {
    header(".git Folder Disk Usage");
    const gitDir = getGitDir();
    if (!gitDir) {
        console.log("Not a git repository.");
        return { total: { name: ".git", size: 0, sizeFormatted: "0 B" }, breakdown: [] };
    }
    const resolvedGitDir = path.resolve(process.cwd(), gitDir);
    // Get total size
    const totalRaw = run(`du -sb "${resolvedGitDir}" 2>/dev/null || du -sk "${resolvedGitDir}" 2>/dev/null`);
    let totalSize = 0;
    if (totalRaw) {
        const parts = totalRaw.split("\t");
        totalSize = parseInt(parts[0], 10);
        // du -sk gives KB on macOS
        if (totalRaw.indexOf("-sk") !== -1 || !run("du -sb /dev/null 2>/dev/null")) {
            // Might be in KB on macOS
        }
    }
    // Fallback: use a cross-platform approach
    const duOutput = run(`du -sk "${resolvedGitDir}"/* 2>/dev/null || du -sk "${resolvedGitDir}" 2>/dev/null`);
    const breakdown = [];
    if (duOutput) {
        for (const line of duOutput.split("\n").filter(Boolean)) {
            const match = line.match(/^(\d+)\s+(.+)$/);
            if (match) {
                const sizeKB = parseInt(match[1], 10);
                const sizeBytes = sizeKB * 1024;
                const name = path.basename(match[2]);
                breakdown.push({ name, size: sizeBytes, sizeFormatted: formatBytes(sizeBytes) });
            }
        }
    }
    breakdown.sort((a, b) => b.size - a.size);
    // Compute total from breakdown if needed
    if (totalSize === 0) {
        totalSize = breakdown.reduce((sum, e) => sum + e.size, 0);
    }
    else {
        // Might be in KB
        if (totalSize < 1024 * 1024 && breakdown.length > 0 && breakdown[0].size > totalSize) {
            totalSize = totalSize * 1024;
        }
    }
    const total = { name: ".git", size: totalSize, sizeFormatted: formatBytes(totalSize) };
    const report = { total, breakdown };
    if (jsonMode)
        return report;
    console.log(`  Total .git size: ${c("bold", formatBytes(totalSize))}`);
    console.log();
    if (breakdown.length > 0) {
        console.log(`  ${c("bold", "Size".padEnd(12))}  ${c("bold", "Directory")}`);
        console.log(`  ${"─".repeat(12)}  ${"─".repeat(30)}`);
        for (const entry of breakdown.slice(0, 15)) {
            const pct = totalSize > 0 ? ((entry.size / totalSize) * 100).toFixed(1) : "0";
            const bar = totalSize > 0 ? "█".repeat(Math.max(1, Math.round((entry.size / totalSize) * 20))) : "";
            console.log(`  ${c("yellow", entry.sizeFormatted.padEnd(12))}  ${entry.name.padEnd(20)} ${c("dim", `${pct}%`)} ${c("green", bar)}`);
        }
    }
    // Also show pack info
    const packCount = run(`find "${resolvedGitDir}/objects/pack" -name "*.pack" 2>/dev/null | wc -l`).trim();
    if (packCount && parseInt(packCount) > 0) {
        console.log();
        console.log(`  Pack files: ${c("bold", packCount)}`);
    }
    // Count loose objects
    const looseCount = run(`find "${resolvedGitDir}/objects" -type f ! -path "*/pack/*" ! -path "*/info/*" 2>/dev/null | wc -l`).trim();
    if (looseCount && parseInt(looseCount) > 0) {
        console.log(`  Loose objects: ${c("bold", looseCount)}`);
    }
    return report;
}
function cmdUntracked() {
    header("Untracked Files");
    const untrackedRaw = run("git ls-files --others --exclude-standard");
    if (!untrackedRaw) {
        if (!jsonMode)
            console.log(c("green", "  No untracked files!"));
        return [];
    }
    const files = [];
    for (const filePath of untrackedRaw.split("\n").filter(Boolean)) {
        const fullPath = path.resolve(process.cwd(), filePath);
        try {
            const stat = fs.statSync(fullPath);
            if (stat.isFile()) {
                files.push({ path: filePath, size: stat.size, sizeFormatted: formatBytes(stat.size) });
            }
        }
        catch {
            files.push({ path: filePath, size: 0, sizeFormatted: "0 B" });
        }
    }
    files.sort((a, b) => b.size - a.size);
    if (jsonMode)
        return files;
    if (files.length === 0) {
        console.log(c("green", "  No untracked files!"));
        return files;
    }
    console.log(`  ${c("bold", "Size".padEnd(12))}  ${c("bold", "File")}`);
    console.log(`  ${"─".repeat(12)}  ${"─".repeat(50)}`);
    for (const f of files.slice(0, 30)) {
        console.log(`  ${c("yellow", f.sizeFormatted.padEnd(12))}  ${f.path}`);
    }
    if (files.length > 30) {
        console.log(c("dim", `  ... and ${files.length - 30} more`));
    }
    const total = files.reduce((sum, f) => sum + f.size, 0);
    console.log();
    console.log(`  ${c("bold", String(files.length))} untracked files, total: ${c("bold", formatBytes(total))}`);
    return files;
}
function cmdMerged() {
    const defaultBranch = getDefaultBranch();
    header(`Branches Already Merged into ${defaultBranch}`);
    const mergedRaw = run(`git branch --merged ${defaultBranch} --format='%(refname:short)|%(committerdate:iso8601)'`);
    const remoteMergedRaw = run(`git branch -r --merged ${defaultBranch} --format='%(refname:short)|%(committerdate:iso8601)'`);
    const merged = [];
    const processLines = (raw, isRemote) => {
        for (const line of raw.split("\n").filter(Boolean)) {
            const [name, date] = line.split("|");
            if (!name)
                continue;
            // Skip the default branch itself and HEAD
            if (name === defaultBranch || name === `origin/${defaultBranch}` || name.includes("/HEAD"))
                continue;
            // Skip current branch marker
            if (name.startsWith("* "))
                continue;
            merged.push({
                name: name.trim(),
                lastCommitDate: date ? date.split(" ")[0] : "unknown",
                isRemote,
            });
        }
    };
    if (mergedRaw)
        processLines(mergedRaw, false);
    if (remoteMergedRaw)
        processLines(remoteMergedRaw, true);
    if (jsonMode)
        return merged;
    if (merged.length === 0) {
        console.log(c("green", "  No merged branches to clean up!"));
        return merged;
    }
    const locals = merged.filter((b) => !b.isRemote);
    const remotes = merged.filter((b) => b.isRemote);
    if (locals.length > 0) {
        console.log(c("bold", "  Local branches:"));
        for (const b of locals) {
            console.log(`    ${c("magenta", b.name.padEnd(40))}  ${c("dim", b.lastCommitDate)}`);
        }
        console.log();
        console.log(c("dim", `  Delete with: git branch -d ${locals.map((b) => b.name).join(" ")}`));
    }
    if (remotes.length > 0) {
        console.log();
        console.log(c("bold", "  Remote branches:"));
        for (const b of remotes) {
            console.log(`    ${c("blue", b.name.padEnd(40))}  ${c("dim", b.lastCommitDate)}`);
        }
    }
    console.log();
    console.log(`  ${c("bold", String(merged.length))} merged branches (${locals.length} local, ${remotes.length} remote)`);
    return merged;
}
function cmdPrune() {
    header("Cleaning Up Repository");
    const gitDir = getGitDir();
    const resolvedGitDir = path.resolve(process.cwd(), gitDir);
    // Size before
    const beforeRaw = run(`du -sk "${resolvedGitDir}" 2>/dev/null`);
    const beforeKB = beforeRaw ? parseInt(beforeRaw.split("\t")[0], 10) : 0;
    const sizeBefore = formatBytes(beforeKB * 1024);
    if (!jsonMode) {
        console.log(`  Size before: ${c("yellow", sizeBefore)}`);
        console.log();
    }
    // Run cleanup
    if (!jsonMode)
        console.log(c("dim", "  Running git gc..."));
    const gcOutput = run("git gc --aggressive --prune=now 2>&1");
    if (!jsonMode)
        console.log(c("dim", "  Running git prune..."));
    const pruneOutput = run("git prune 2>&1");
    if (!jsonMode)
        console.log(c("dim", "  Running git repack..."));
    const repackOutput = run("git repack -a -d -f --depth=250 --window=250 2>&1");
    // Remove dangling objects
    if (!jsonMode)
        console.log(c("dim", "  Removing reflog entries..."));
    run("git reflog expire --expire=now --all 2>&1");
    // Size after
    const afterRaw = run(`du -sk "${resolvedGitDir}" 2>/dev/null`);
    const afterKB = afterRaw ? parseInt(afterRaw.split("\t")[0], 10) : 0;
    const sizeAfter = formatBytes(afterKB * 1024);
    const saved = (beforeKB - afterKB) * 1024;
    const result = { gcOutput, pruneOutput, repackOutput, sizeBefore, sizeAfter };
    if (jsonMode)
        return result;
    console.log();
    console.log(`  Size after:  ${c("green", sizeAfter)}`);
    if (saved > 0) {
        console.log(`  Saved:       ${c("bold", c("green", formatBytes(saved)))}`);
    }
    else {
        console.log(`  ${c("dim", "Repository was already well-packed.")}`);
    }
    return result;
}
function cmdIgnored() {
    header("Ignored Files Still Being Tracked");
    const ignoredRaw = run("git ls-files -i --exclude-standard");
    if (!ignoredRaw) {
        if (!jsonMode)
            console.log(c("green", "  No ignored files are being tracked!"));
        return [];
    }
    const files = [];
    for (const filePath of ignoredRaw.split("\n").filter(Boolean)) {
        const fullPath = path.resolve(process.cwd(), filePath);
        let size = 0;
        try {
            const stat = fs.statSync(fullPath);
            size = stat.size;
        }
        catch {
            // file might not exist on disk
        }
        files.push({ path: filePath, size, sizeFormatted: formatBytes(size) });
    }
    files.sort((a, b) => b.size - a.size);
    if (jsonMode)
        return files;
    if (files.length === 0) {
        console.log(c("green", "  No ignored files are being tracked!"));
        return files;
    }
    console.log(`  ${c("bold", "Size".padEnd(12))}  ${c("bold", "File")}`);
    console.log(`  ${"─".repeat(12)}  ${"─".repeat(50)}`);
    for (const f of files) {
        console.log(`  ${c("red", f.sizeFormatted.padEnd(12))}  ${f.path}`);
    }
    console.log();
    console.log(`  ${c("bold", String(files.length))} files in .gitignore are still tracked.`);
    console.log(c("dim", `  Remove with: git rm --cached <file>`));
    return files;
}
function cmdReport() {
    header("Repository Health Report");
    const repoPath = process.cwd();
    const gitDir = getGitDir();
    const resolvedGitDir = path.resolve(process.cwd(), gitDir);
    // Git dir size
    const sizeRaw = run(`du -sk "${resolvedGitDir}" 2>/dev/null`);
    const sizeKB = sizeRaw ? parseInt(sizeRaw.split("\t")[0], 10) : 0;
    const gitDirSize = formatBytes(sizeKB * 1024);
    // Total commits
    const commitCountRaw = run("git rev-list --all --count");
    const totalCommits = parseInt(commitCountRaw, 10) || 0;
    // Total branches
    const branchCountRaw = run("git branch -a | wc -l");
    const totalBranches = parseInt(branchCountRaw.trim(), 10) || 0;
    // Stale branches
    const staleBranches = cmdBranches(30);
    const staleBranchCount = staleBranches.length;
    // Merged branches
    const mergedBranches = cmdMerged();
    const mergedBranchCount = mergedBranches.length;
    // Untracked
    const untrackedFiles = cmdUntracked();
    const untrackedCount = untrackedFiles.length;
    const untrackedTotal = untrackedFiles.reduce((sum, f) => sum + f.size, 0);
    // Ignored but tracked
    const ignoredTracked = cmdIgnored();
    const ignoredCount = ignoredTracked.length;
    // Largest blob
    const largeFiles = cmdLarge();
    const largest = largeFiles.length > 0 ? largeFiles[0] : null;
    // Build recommendations
    const recommendations = [];
    if (sizeKB > 100 * 1024) {
        recommendations.push(`Repository .git is ${gitDirSize} - consider running 'gitclean prune'`);
    }
    if (staleBranchCount > 5) {
        recommendations.push(`${staleBranchCount} stale branches - review and delete unused ones`);
    }
    if (mergedBranchCount > 3) {
        recommendations.push(`${mergedBranchCount} merged branches can be safely deleted`);
    }
    if (untrackedCount > 10) {
        recommendations.push(`${untrackedCount} untracked files (${formatBytes(untrackedTotal)}) - add to .gitignore or remove`);
    }
    if (ignoredCount > 0) {
        recommendations.push(`${ignoredCount} ignored files still tracked - run 'git rm --cached' on them`);
    }
    if (largest && largest.size > 10 * 1024 * 1024) {
        recommendations.push(`Large blob: ${largest.path} (${largest.sizeFormatted}) - consider git-lfs`);
    }
    if (recommendations.length === 0) {
        recommendations.push("Repository looks healthy!");
    }
    const summary = {
        repoPath,
        gitDirSize,
        totalCommits,
        totalBranches,
        staleBranches: staleBranchCount,
        mergedBranches: mergedBranchCount,
        untrackedFiles: untrackedCount,
        untrackedSize: formatBytes(untrackedTotal),
        ignoredTracked: ignoredCount,
        largestBlob: largest ? largest.path : "none",
        largestBlobSize: largest ? largest.sizeFormatted : "0 B",
        recommendations,
    };
    if (jsonMode)
        return summary;
    console.log();
    console.log(c("bold", "  Summary"));
    console.log(`  ${"─".repeat(50)}`);
    console.log(`  Repository:       ${c("cyan", repoPath)}`);
    console.log(`  .git size:        ${c("yellow", gitDirSize)}`);
    console.log(`  Total commits:    ${c("white", String(totalCommits))}`);
    console.log(`  Total branches:   ${c("white", String(totalBranches))}`);
    console.log(`  Stale branches:   ${staleBranchCount > 5 ? c("red", String(staleBranchCount)) : c("green", String(staleBranchCount))}`);
    console.log(`  Merged branches:  ${mergedBranchCount > 3 ? c("yellow", String(mergedBranchCount)) : c("green", String(mergedBranchCount))}`);
    console.log(`  Untracked files:  ${untrackedCount > 10 ? c("yellow", String(untrackedCount)) : c("green", String(untrackedCount))} (${formatBytes(untrackedTotal)})`);
    console.log(`  Ignored+tracked:  ${ignoredCount > 0 ? c("red", String(ignoredCount)) : c("green", String(ignoredCount))}`);
    console.log(`  Largest blob:     ${largest ? `${c("yellow", largest.sizeFormatted)} ${c("dim", largest.path)}` : c("green", "none")}`);
    console.log();
    console.log(c("bold", "  Recommendations"));
    console.log(`  ${"─".repeat(50)}`);
    for (const rec of recommendations) {
        const icon = rec.includes("healthy") ? c("green", "+") : c("yellow", "!");
        console.log(`  ${icon} ${rec}`);
    }
    return summary;
}
// ── CLI ──────────────────────────────────────────────────────────────
let jsonMode = false;
function showHelp() {
    console.log(`
${c("bold", "gitclean")} — Clean up git repos

${c("bold", "Usage:")}
  gitclean <command> [options]

${c("bold", "Commands:")}
  large       Find top 20 largest blobs ever committed
  branches    List branches not updated in 30+ days
  size        Show .git folder disk usage breakdown
  untracked   List untracked files with sizes
  merged      List branches already merged to main
  prune       Run git gc, prune, and repack
  ignored     Find .gitignore files still tracked
  report      Full health check with recommendations

${c("bold", "Options:")}
  --json      Output results as JSON
  --help, -h  Show this help message

${c("bold", "Examples:")}
  gitclean large
  gitclean branches --json
  gitclean report
  gitclean prune
`);
}
function main() {
    const args = process.argv.slice(2);
    // Parse flags
    jsonMode = args.includes("--json");
    const filteredArgs = args.filter((a) => a !== "--json");
    if (filteredArgs.includes("--help") || filteredArgs.includes("-h") || filteredArgs.length === 0) {
        showHelp();
        process.exit(0);
    }
    const command = filteredArgs[0];
    if (!isGitRepo()) {
        if (jsonMode) {
            console.log(JSON.stringify({ error: "Not a git repository" }));
        }
        else {
            console.error(c("red", "Error: Not inside a git repository."));
        }
        process.exit(1);
    }
    let result;
    switch (command) {
        case "large":
            result = cmdLarge();
            break;
        case "branches":
            result = cmdBranches();
            break;
        case "size":
            result = cmdSize();
            break;
        case "untracked":
            result = cmdUntracked();
            break;
        case "merged":
            result = cmdMerged();
            break;
        case "prune":
            result = cmdPrune();
            break;
        case "ignored":
            result = cmdIgnored();
            break;
        case "report":
            result = cmdReport();
            break;
        default:
            if (jsonMode) {
                console.log(JSON.stringify({ error: `Unknown command: ${command}` }));
            }
            else {
                console.error(c("red", `Unknown command: ${command}`));
                console.error(`Run ${c("bold", "gitclean --help")} for usage.`);
            }
            process.exit(1);
    }
    if (jsonMode && result !== undefined) {
        console.log(JSON.stringify(result, null, 2));
    }
    if (!jsonMode)
        console.log();
}
main();
//# sourceMappingURL=index.js.map