"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.list = list;
const gh_1 = require("../gh");
const format_1 = require("../format");
function list(options = {}) {
    const state = options.state || "open";
    const limit = options.limit || 30;
    let cmd = `pr list --state ${state} --limit ${limit} --json number,title,author,state,isDraft,headRefName,createdAt,statusCheckRollup,reviewDecision`;
    if (options.author) {
        cmd += ` --author ${options.author}`;
    }
    if (options.label) {
        cmd += ` --label "${options.label}"`;
    }
    const prs = (0, gh_1.ghJson)(cmd);
    if (prs.length === 0) {
        console.log((0, format_1.gray)(`No ${state} pull requests found.`));
        return;
    }
    console.log((0, format_1.heading)(`${state.toUpperCase()} Pull Requests (${prs.length})`));
    console.log();
    const rows = [];
    rows.push([(0, format_1.bold)("#"), (0, format_1.bold)("Title"), (0, format_1.bold)("Author"), (0, format_1.bold)("Branch"), (0, format_1.bold)("Checks"), (0, format_1.bold)("Review"), (0, format_1.bold)("Age")]);
    for (const pr of prs) {
        const num = (0, format_1.cyan)(`#${pr.number}`);
        const title = pr.isDraft ? (0, format_1.gray)(pr.title) : pr.title;
        const author = pr.author.login;
        const branch = (0, format_1.gray)(truncate(pr.headRefName, 20));
        const checks = formatChecks(pr.statusCheckRollup);
        const review = formatReview(pr.reviewDecision);
        const age = timeAgo(pr.createdAt);
        rows.push([num, truncate(title, 45), author, branch, checks, review, (0, format_1.gray)(age)]);
    }
    console.log((0, format_1.table)(rows));
    console.log();
}
function formatChecks(checks) {
    if (!checks || checks.length === 0)
        return (0, format_1.gray)("--");
    const passed = checks.filter((c) => c.state === "SUCCESS" || c.state === "COMPLETED").length;
    const failed = checks.filter((c) => c.state === "FAILURE" || c.state === "ERROR").length;
    const pending = checks.filter((c) => c.state === "PENDING" || c.state === "IN_PROGRESS" || c.state === "QUEUED").length;
    if (failed > 0)
        return (0, format_1.red)(`${failed} failed`);
    if (pending > 0)
        return (0, format_1.yellow)(`${pending} pending`);
    if (passed > 0)
        return (0, format_1.green)(`${passed} passed`);
    return (0, format_1.gray)("--");
}
function formatReview(decision) {
    if (!decision)
        return (0, format_1.gray)("--");
    switch (decision) {
        case "APPROVED":
            return (0, format_1.green)("Approved");
        case "CHANGES_REQUESTED":
            return (0, format_1.red)("Changes");
        case "REVIEW_REQUIRED":
            return (0, format_1.yellow)("Pending");
        default:
            return (0, format_1.gray)(decision);
    }
}
function truncate(s, max) {
    if (s.length <= max)
        return s;
    return s.slice(0, max - 1) + "\u2026";
}
function timeAgo(dateStr) {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 60)
        return `${mins}m`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24)
        return `${hrs}h`;
    const days = Math.floor(hrs / 24);
    if (days < 30)
        return `${days}d`;
    const months = Math.floor(days / 30);
    return `${months}mo`;
}
//# sourceMappingURL=list.js.map