"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.git = git;
exports.gitSafe = gitSafe;
exports.getCurrentBranch = getCurrentBranch;
exports.isGitRepo = isGitRepo;
exports.parseStashList = parseStashList;
const child_process_1 = require("child_process");
function git(args) {
    try {
        return (0, child_process_1.execSync)(`git ${args}`, {
            encoding: "utf-8",
            maxBuffer: 10 * 1024 * 1024,
        }).trim();
    }
    catch (err) {
        if (err.stderr) {
            throw new Error(err.stderr.toString().trim());
        }
        throw err;
    }
}
function gitSafe(args) {
    try {
        return git(args);
    }
    catch {
        return null;
    }
}
function getCurrentBranch() {
    return gitSafe("rev-parse --abbrev-ref HEAD") ?? "unknown";
}
function isGitRepo() {
    return gitSafe("rev-parse --is-inside-work-tree") === "true";
}
function parseStashList() {
    const raw = gitSafe('stash list --format="%gd||%gs||%ci||%H"');
    if (!raw)
        return [];
    return raw.split("\n").filter(Boolean).map((line) => {
        const [ref, rawMessage, date, hash] = line.split("||");
        const index = parseInt(ref.replace("stash@{", "").replace("}", ""), 10);
        // Extract branch from message like "On branch-name: message"
        let branch = "unknown";
        let message = rawMessage;
        const branchMatch = rawMessage.match(/^(?:On |WIP on )([^:]+):\s*(.*)/);
        if (branchMatch) {
            branch = branchMatch[1];
            message = branchMatch[2] || rawMessage;
        }
        return { index, ref, branch, message, date, hash };
    });
}
//# sourceMappingURL=git.js.map