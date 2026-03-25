"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.review = review;
const gh_1 = require("../gh");
const format_1 = require("../format");
function review(prNumber) {
    const num = parseInt(prNumber, 10);
    if (isNaN(num)) {
        console.error("Error: PR number must be a valid integer.");
        process.exit(1);
    }
    // Get PR details
    const pr = (0, gh_1.ghJson)(`pr view ${num} --json number,title,author,state,isDraft,body,headRefName,baseRefName,additions,deletions,changedFiles,reviewDecision,statusCheckRollup,reviews,comments`);
    console.log((0, format_1.heading)(`PR #${num}: ${pr.title}`));
    console.log();
    // Basic info
    console.log(`${(0, format_1.bold)("Author:")}   ${pr.author.login}`);
    console.log(`${(0, format_1.bold)("State:")}    ${pr.isDraft ? (0, format_1.gray)("DRAFT") : pr.state}`);
    console.log(`${(0, format_1.bold)("Branch:")}   ${(0, format_1.cyan)(pr.headRefName)} -> ${(0, format_1.cyan)(pr.baseRefName)}`);
    console.log(`${(0, format_1.bold)("Changes:")}  ${(0, format_1.green)(`+${pr.additions}`)} ${(0, format_1.red)(`-${pr.deletions}`)} in ${pr.changedFiles} files`);
    console.log(`${(0, format_1.bold)("Review:")}   ${formatReviewDecision(pr.reviewDecision)}`);
    console.log();
    // Status checks
    if (pr.statusCheckRollup && pr.statusCheckRollup.length > 0) {
        console.log((0, format_1.bold)("Status Checks:"));
        for (const check of pr.statusCheckRollup) {
            const name = check.name || check.context || "unknown";
            const status = check.conclusion || check.state || "unknown";
            const icon = statusIcon(status);
            console.log(`  ${icon} ${name} ${(0, format_1.gray)("—")} ${(0, format_1.checkColor)(status)}`);
        }
        console.log();
    }
    // Reviews
    if (pr.reviews && pr.reviews.length > 0) {
        console.log((0, format_1.bold)("Reviews:"));
        for (const r of pr.reviews) {
            const icon = reviewIcon(r.state);
            console.log(`  ${icon} ${(0, format_1.bold)(r.author.login)} ${(0, format_1.gray)("—")} ${formatReviewState(r.state)}`);
            if (r.body) {
                console.log(`    ${(0, format_1.gray)(r.body.split("\n")[0])}`);
            }
        }
        console.log();
    }
    // Comments
    if (pr.comments && pr.comments.length > 0) {
        console.log((0, format_1.bold)(`Comments (${pr.comments.length}):`));
        for (const c of pr.comments.slice(-5)) {
            console.log(`  ${(0, format_1.bold)(c.author.login)} ${(0, format_1.gray)(timeAgo(c.createdAt))}:`);
            const lines = c.body.split("\n").slice(0, 3);
            for (const line of lines) {
                console.log(`    ${line}`);
            }
            if (c.body.split("\n").length > 3) {
                console.log((0, format_1.gray)("    ..."));
            }
            console.log();
        }
    }
    // Diff summary
    console.log((0, format_1.bold)("Diff:"));
    try {
        const diff = (0, gh_1.gh)(`pr diff ${num} --stat`);
        console.log(diff);
    }
    catch {
        console.log((0, format_1.gray)("  Unable to fetch diff."));
    }
    console.log();
}
function formatReviewDecision(decision) {
    if (!decision)
        return (0, format_1.gray)("No reviews");
    switch (decision) {
        case "APPROVED":
            return (0, format_1.green)("Approved");
        case "CHANGES_REQUESTED":
            return (0, format_1.red)("Changes Requested");
        case "REVIEW_REQUIRED":
            return (0, format_1.yellow)("Review Required");
        default:
            return decision;
    }
}
function formatReviewState(state) {
    switch (state) {
        case "APPROVED":
            return (0, format_1.green)("approved");
        case "CHANGES_REQUESTED":
            return (0, format_1.red)("requested changes");
        case "COMMENTED":
            return (0, format_1.blue)("commented");
        case "DISMISSED":
            return (0, format_1.gray)("dismissed");
        case "PENDING":
            return (0, format_1.yellow)("pending");
        default:
            return state;
    }
}
function statusIcon(status) {
    switch (status.toUpperCase()) {
        case "SUCCESS":
        case "COMPLETED":
            return (0, format_1.green)("*");
        case "FAILURE":
        case "ERROR":
            return (0, format_1.red)("x");
        case "PENDING":
        case "IN_PROGRESS":
        case "QUEUED":
            return (0, format_1.yellow)("o");
        default:
            return (0, format_1.gray)("?");
    }
}
function reviewIcon(state) {
    switch (state) {
        case "APPROVED":
            return (0, format_1.green)("*");
        case "CHANGES_REQUESTED":
            return (0, format_1.red)("!");
        case "COMMENTED":
            return (0, format_1.blue)(">");
        default:
            return (0, format_1.gray)("-");
    }
}
function timeAgo(dateStr) {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 60)
        return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24)
        return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
}
//# sourceMappingURL=review.js.map