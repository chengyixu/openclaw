"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.create = create;
const gh_1 = require("../gh");
const format_1 = require("../format");
function create(options = {}) {
    const branch = (0, gh_1.getCurrentBranch)();
    const base = options.base || (0, gh_1.getDefaultBranch)();
    if (branch === base) {
        console.error(`Error: Cannot create PR from ${base} to ${base}. Switch to a feature branch first.`);
        process.exit(1);
    }
    // Push branch to remote if not already there
    try {
        (0, gh_1.git)(`push -u origin ${branch}`);
        console.log((0, format_1.green)(`Pushed ${branch} to origin`));
    }
    catch {
        // Branch may already be pushed
    }
    const title = options.title || (0, gh_1.branchToTitle)(branch);
    const commits = (0, gh_1.getCommitsSince)(base);
    const body = options.body || generateBody(commits, branch);
    let cmd = `pr create --title "${escapeQuotes(title)}" --body "${escapeQuotes(body)}" --base ${base}`;
    if (options.draft) {
        cmd += " --draft";
    }
    if (options.reviewer) {
        cmd += ` --reviewer ${options.reviewer}`;
    }
    if (options.label) {
        cmd += ` --label "${escapeQuotes(options.label)}"`;
    }
    console.log((0, format_1.bold)("Creating PR..."));
    console.log((0, format_1.cyan)(`  Title: ${title}`));
    console.log((0, format_1.cyan)(`  Base:  ${base}`));
    console.log((0, format_1.cyan)(`  Head:  ${branch}`));
    if (options.draft)
        console.log((0, format_1.cyan)("  Mode:  Draft"));
    console.log();
    const result = (0, gh_1.gh)(cmd);
    console.log((0, format_1.green)("PR created successfully!"));
    console.log(result);
}
function generateBody(commits, branch) {
    const lines = [];
    lines.push("## Summary");
    lines.push("");
    lines.push(`Branch: \`${branch}\``);
    lines.push("");
    if (commits.length > 0) {
        lines.push("## Commits");
        lines.push("");
        for (const c of commits) {
            lines.push(`- ${c}`);
        }
        lines.push("");
    }
    lines.push("## Test Plan");
    lines.push("");
    lines.push("- [ ] Tests pass locally");
    lines.push("- [ ] Reviewed changes");
    lines.push("");
    return lines.join("\n");
}
function escapeQuotes(s) {
    return s.replace(/"/g, '\\"');
}
//# sourceMappingURL=create.js.map