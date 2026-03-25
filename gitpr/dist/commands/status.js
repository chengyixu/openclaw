"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.status = status;
const gh_1 = require("../gh");
const format_1 = require("../format");
function status() {
    const branch = (0, gh_1.getCurrentBranch)();
    console.log((0, format_1.heading)(`PR Status for ${branch}`));
    console.log();
    let pr;
    try {
        pr = (0, gh_1.ghJson)(`pr view --json number,title,state,isDraft,url,headRefName,baseRefName,additions,deletions,changedFiles,reviewDecision,statusCheckRollup,reviews,mergeable,createdAt,updatedAt`);
    }
    catch {
        console.log((0, format_1.gray)("No pull request found for the current branch."));
        console.log((0, format_1.gray)(`Branch: ${branch}`));
        console.log();
        console.log(`Run ${(0, format_1.cyan)("gitpr create")} to create a PR.`);
        return;
    }
    const stateStr = pr.isDraft ? "DRAFT" : pr.state;
    console.log(`${(0, format_1.bold)("PR:")}       ${(0, format_1.cyan)(`#${pr.number}`)} ${pr.title}`);
    console.log(`${(0, format_1.bold)("State:")}    ${(0, format_1.stateColor)(stateStr)}`);
    console.log(`${(0, format_1.bold)("Branch:")}   ${pr.headRefName} -> ${pr.baseRefName}`);
    console.log(`${(0, format_1.bold)("Changes:")}  ${(0, format_1.green)(`+${pr.additions}`)} ${(0, format_1.red)(`-${pr.deletions}`)} in ${pr.changedFiles} files`);
    console.log(`${(0, format_1.bold)("URL:")}      ${pr.url}`);
    console.log(`${(0, format_1.bold)("Created:")}  ${new Date(pr.createdAt).toLocaleDateString()}`);
    console.log(`${(0, format_1.bold)("Updated:")}  ${new Date(pr.updatedAt).toLocaleDateString()}`);
    console.log();
    // Mergeable
    if (pr.mergeable) {
        const mergeIcon = pr.mergeable === "MERGEABLE" ? (0, format_1.green)("Yes") : pr.mergeable === "CONFLICTING" ? (0, format_1.red)("Conflicts") : (0, format_1.yellow)(pr.mergeable);
        console.log(`${(0, format_1.bold)("Mergeable:")} ${mergeIcon}`);
    }
    // Review decision
    if (pr.reviewDecision) {
        console.log(`${(0, format_1.bold)("Review:")}    ${formatReview(pr.reviewDecision)}`);
    }
    // Checks
    if (pr.statusCheckRollup && pr.statusCheckRollup.length > 0) {
        console.log();
        console.log((0, format_1.bold)("Checks:"));
        const passed = pr.statusCheckRollup.filter((c) => c.conclusion === "SUCCESS" || c.state === "SUCCESS").length;
        const failed = pr.statusCheckRollup.filter((c) => c.conclusion === "FAILURE" || c.conclusion === "ERROR").length;
        const pending = pr.statusCheckRollup.filter((c) => !c.conclusion || c.conclusion === "" || c.state === "PENDING").length;
        const total = pr.statusCheckRollup.length;
        console.log(`  ${(0, format_1.green)(`${passed} passed`)}, ${failed > 0 ? (0, format_1.red)(`${failed} failed`) : (0, format_1.gray)("0 failed")}, ${pending > 0 ? (0, format_1.yellow)(`${pending} pending`) : (0, format_1.gray)("0 pending")} / ${total} total`);
        // Show failing checks
        if (failed > 0) {
            console.log();
            console.log((0, format_1.red)("  Failing:"));
            for (const c of pr.statusCheckRollup) {
                if (c.conclusion === "FAILURE" || c.conclusion === "ERROR") {
                    console.log(`    ${(0, format_1.red)("x")} ${c.name || c.context}`);
                }
            }
        }
    }
    // Reviews
    if (pr.reviews && pr.reviews.length > 0) {
        console.log();
        console.log((0, format_1.bold)("Reviewers:"));
        for (const r of pr.reviews) {
            const icon = r.state === "APPROVED" ? (0, format_1.green)("*") : r.state === "CHANGES_REQUESTED" ? (0, format_1.red)("!") : (0, format_1.gray)("-");
            console.log(`  ${icon} ${r.author.login}: ${formatReview(r.state)}`);
        }
    }
    console.log();
}
function formatReview(state) {
    switch (state) {
        case "APPROVED":
            return (0, format_1.green)("Approved");
        case "CHANGES_REQUESTED":
            return (0, format_1.red)("Changes Requested");
        case "REVIEW_REQUIRED":
            return (0, format_1.yellow)("Review Required");
        default:
            return (0, format_1.gray)(state);
    }
}
//# sourceMappingURL=status.js.map