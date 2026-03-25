"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.gh = gh;
exports.git = git;
exports.ghJson = ghJson;
exports.getCurrentBranch = getCurrentBranch;
exports.getDefaultBranch = getDefaultBranch;
exports.getRepoSlug = getRepoSlug;
exports.branchToTitle = branchToTitle;
exports.getCommitsSince = getCommitsSince;
const child_process_1 = require("child_process");
const EXEC_OPTS = {
    encoding: "utf-8",
    maxBuffer: 10 * 1024 * 1024,
    stdio: ["pipe", "pipe", "pipe"],
};
function gh(args) {
    try {
        return (0, child_process_1.execSync)(`gh ${args}`, EXEC_OPTS).trim();
    }
    catch (err) {
        const stderr = err.stderr?.toString().trim() || err.message;
        throw new Error(`gh command failed: ${stderr}`);
    }
}
function git(args) {
    try {
        return (0, child_process_1.execSync)(`git ${args}`, EXEC_OPTS).trim();
    }
    catch (err) {
        const stderr = err.stderr?.toString().trim() || err.message;
        throw new Error(`git command failed: ${stderr}`);
    }
}
function ghJson(args) {
    const raw = gh(args);
    return JSON.parse(raw);
}
function getCurrentBranch() {
    return git("rev-parse --abbrev-ref HEAD");
}
function getDefaultBranch() {
    try {
        const remote = gh("repo view --json defaultBranchRef --jq .defaultBranchRef.name");
        return remote || "main";
    }
    catch {
        return "main";
    }
}
function getRepoSlug() {
    return gh("repo view --json nameWithOwner --jq .nameWithOwner");
}
function branchToTitle(branch) {
    return branch
        .replace(/^(feature|fix|bugfix|hotfix|chore|docs|refactor|test)\//i, "")
        .replace(/[-_]/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase())
        .trim();
}
function getCommitsSince(base) {
    try {
        const log = git(`log ${base}..HEAD --pretty=format:%s`);
        return log ? log.split("\n").filter(Boolean) : [];
    }
    catch {
        return [];
    }
}
//# sourceMappingURL=gh.js.map