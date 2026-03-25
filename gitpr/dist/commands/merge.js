"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.merge = merge;
const gh_1 = require("../gh");
const format_1 = require("../format");
function merge(prNumber, options = {}) {
    const num = parseInt(prNumber, 10);
    if (isNaN(num)) {
        console.error("Error: PR number must be a valid integer.");
        process.exit(1);
    }
    const method = options.method || "squash";
    const deleteBranch = options.delete !== false; // Default true
    // Check PR state first
    const pr = (0, gh_1.ghJson)(`pr view ${num} --json state,title,mergeable,statusCheckRollup,reviewDecision`);
    if (pr.state !== "OPEN") {
        console.error((0, format_1.red)(`PR #${num} is ${pr.state}, cannot merge.`));
        process.exit(1);
    }
    if (pr.mergeable === "CONFLICTING") {
        console.error((0, format_1.red)(`PR #${num} has merge conflicts. Resolve them first.`));
        process.exit(1);
    }
    // Warn about failing checks
    if (pr.statusCheckRollup) {
        const failing = pr.statusCheckRollup.filter((c) => c.conclusion === "FAILURE" || c.conclusion === "ERROR");
        if (failing.length > 0) {
            console.log((0, format_1.yellow)(`Warning: ${failing.length} check(s) failing.`));
        }
    }
    console.log((0, format_1.bold)(`Merging PR #${num}: ${pr.title}`));
    console.log((0, format_1.cyan)(`  Method: ${method}`));
    console.log((0, format_1.cyan)(`  Delete branch: ${deleteBranch}`));
    console.log();
    let cmd = `pr merge ${num} --${method}`;
    if (deleteBranch) {
        cmd += " --delete-branch";
    }
    if (options.admin) {
        cmd += " --admin";
    }
    const result = (0, gh_1.gh)(cmd);
    if (result) {
        console.log(result);
    }
    console.log((0, format_1.green)(`PR #${num} merged successfully!`));
}
//# sourceMappingURL=merge.js.map