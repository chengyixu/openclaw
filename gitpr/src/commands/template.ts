import { getCurrentBranch, getDefaultBranch, getCommitsSince, git } from "../gh";
import { bold, cyan, gray } from "../format";

export function template(): void {
  const branch = getCurrentBranch();
  const base = getDefaultBranch();
  const commits = getCommitsSince(base);

  console.log(bold("Generated PR Template:"));
  console.log(gray("─".repeat(50)));
  console.log();

  // Title
  const title = branchToTitle(branch);
  console.log(`## ${title}`);
  console.log();

  // Summary
  console.log("## Summary");
  console.log();
  console.log(`Branch: \`${branch}\` -> \`${base}\``);
  console.log();

  if (commits.length > 0) {
    console.log("### Changes");
    console.log();
    for (const c of commits) {
      console.log(`- ${c}`);
    }
    console.log();
  }

  // Diff stats
  try {
    const stats = git(`diff --stat ${base}...HEAD`);
    if (stats) {
      console.log("### Files Changed");
      console.log();
      console.log("```");
      console.log(stats);
      console.log("```");
      console.log();
    }
  } catch {
    // No diff available
  }

  // Template sections
  console.log("## Motivation");
  console.log();
  console.log("<!-- Why is this change needed? -->");
  console.log();
  console.log("## Test Plan");
  console.log();
  console.log("- [ ] Tests pass locally");
  console.log("- [ ] New tests added (if applicable)");
  console.log("- [ ] Manual testing done");
  console.log();
  console.log("## Screenshots");
  console.log();
  console.log("<!-- Add screenshots if UI changes -->");
  console.log();
  console.log("## Checklist");
  console.log();
  console.log("- [ ] Code follows project style guidelines");
  console.log("- [ ] Self-review completed");
  console.log("- [ ] Documentation updated (if applicable)");
  console.log("- [ ] No breaking changes");
}

function branchToTitle(branch: string): string {
  return branch
    .replace(/^(feature|fix|bugfix|hotfix|chore|docs|refactor|test)\//i, "")
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}
