"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getIssue = getIssue;
exports.slugify = slugify;
exports.branchNameFromIssue = branchNameFromIssue;
const child_process_1 = require("child_process");
function getIssue(issueNumber) {
    try {
        const raw = (0, child_process_1.execSync)(`gh issue view ${issueNumber} --json number,title,labels`, {
            encoding: 'utf-8',
            stdio: ['pipe', 'pipe', 'pipe'],
        }).trim();
        const data = JSON.parse(raw);
        return {
            number: data.number,
            title: data.title,
            labels: (data.labels || []).map((l) => l.name),
        };
    }
    catch (err) {
        throw new Error(`Failed to fetch issue #${issueNumber}. Make sure 'gh' CLI is installed and authenticated.\n${err.stderr || err.message}`);
    }
}
function slugify(text) {
    return text
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')
        .substring(0, 60);
}
function branchNameFromIssue(issue) {
    const slug = slugify(issue.title);
    return `${issue.number}-${slug}`;
}
//# sourceMappingURL=github.js.map