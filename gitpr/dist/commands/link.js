"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.link = link;
const gh_1 = require("../gh");
const format_1 = require("../format");
function link(prNumber, options) {
    const num = parseInt(prNumber, 10);
    if (isNaN(num)) {
        console.error("Error: PR number must be a valid integer.");
        process.exit(1);
    }
    const issueNum = parseInt(options.issue, 10);
    if (isNaN(issueNum)) {
        console.error("Error: Issue number must be a valid integer.");
        process.exit(1);
    }
    const keyword = options.keyword || "Closes";
    const validKeywords = ["Closes", "Fixes", "Resolves", "Related to"];
    if (!validKeywords.includes(keyword)) {
        console.log((0, format_1.gray)(`Note: Using custom keyword "${keyword}". Standard keywords: ${validKeywords.join(", ")}`));
    }
    // Get current PR body
    const pr = (0, gh_1.ghJson)(`pr view ${num} --json body,title`);
    const currentBody = pr.body || "";
    // Check if already linked
    const linkText = `${keyword} #${issueNum}`;
    if (currentBody.includes(`#${issueNum}`)) {
        console.log((0, format_1.gray)(`Issue #${issueNum} is already referenced in PR #${num}.`));
        return;
    }
    // Append link to body
    const newBody = currentBody.trim() + `\n\n${linkText}\n`;
    (0, gh_1.gh)(`pr edit ${num} --body "${escapeQuotes(newBody)}"`);
    console.log((0, format_1.green)(`Linked PR #${num} to issue #${issueNum}`));
    console.log((0, format_1.cyan)(`  Added: ${linkText}`));
}
function escapeQuotes(s) {
    return s.replace(/"/g, '\\"').replace(/\n/g, "\\n");
}
//# sourceMappingURL=link.js.map