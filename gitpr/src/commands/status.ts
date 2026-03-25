import { gh, ghJson, getCurrentBranch } from "../gh";
import { bold, green, yellow, red, gray, cyan, heading, checkColor, stateColor } from "../format";

export function status(): void {
  const branch = getCurrentBranch();

  console.log(heading(`PR Status for ${branch}`));
  console.log();

  let pr: any;
  try {
    pr = ghJson(
      `pr view --json number,title,state,isDraft,url,headRefName,baseRefName,additions,deletions,changedFiles,reviewDecision,statusCheckRollup,reviews,mergeable,createdAt,updatedAt`
    );
  } catch {
    console.log(gray("No pull request found for the current branch."));
    console.log(gray(`Branch: ${branch}`));
    console.log();
    console.log(`Run ${cyan("gitpr create")} to create a PR.`);
    return;
  }

  const stateStr = pr.isDraft ? "DRAFT" : pr.state;
  console.log(`${bold("PR:")}       ${cyan(`#${pr.number}`)} ${pr.title}`);
  console.log(`${bold("State:")}    ${stateColor(stateStr)}`);
  console.log(`${bold("Branch:")}   ${pr.headRefName} -> ${pr.baseRefName}`);
  console.log(`${bold("Changes:")}  ${green(`+${pr.additions}`)} ${red(`-${pr.deletions}`)} in ${pr.changedFiles} files`);
  console.log(`${bold("URL:")}      ${pr.url}`);
  console.log(`${bold("Created:")}  ${new Date(pr.createdAt).toLocaleDateString()}`);
  console.log(`${bold("Updated:")}  ${new Date(pr.updatedAt).toLocaleDateString()}`);
  console.log();

  // Mergeable
  if (pr.mergeable) {
    const mergeIcon = pr.mergeable === "MERGEABLE" ? green("Yes") : pr.mergeable === "CONFLICTING" ? red("Conflicts") : yellow(pr.mergeable);
    console.log(`${bold("Mergeable:")} ${mergeIcon}`);
  }

  // Review decision
  if (pr.reviewDecision) {
    console.log(`${bold("Review:")}    ${formatReview(pr.reviewDecision)}`);
  }

  // Checks
  if (pr.statusCheckRollup && pr.statusCheckRollup.length > 0) {
    console.log();
    console.log(bold("Checks:"));
    const passed = pr.statusCheckRollup.filter((c: any) => c.conclusion === "SUCCESS" || c.state === "SUCCESS").length;
    const failed = pr.statusCheckRollup.filter((c: any) => c.conclusion === "FAILURE" || c.conclusion === "ERROR").length;
    const pending = pr.statusCheckRollup.filter((c: any) => !c.conclusion || c.conclusion === "" || c.state === "PENDING").length;
    const total = pr.statusCheckRollup.length;

    console.log(`  ${green(`${passed} passed`)}, ${failed > 0 ? red(`${failed} failed`) : gray("0 failed")}, ${pending > 0 ? yellow(`${pending} pending`) : gray("0 pending")} / ${total} total`);

    // Show failing checks
    if (failed > 0) {
      console.log();
      console.log(red("  Failing:"));
      for (const c of pr.statusCheckRollup) {
        if (c.conclusion === "FAILURE" || c.conclusion === "ERROR") {
          console.log(`    ${red("x")} ${c.name || c.context}`);
        }
      }
    }
  }

  // Reviews
  if (pr.reviews && pr.reviews.length > 0) {
    console.log();
    console.log(bold("Reviewers:"));
    for (const r of pr.reviews) {
      const icon = r.state === "APPROVED" ? green("*") : r.state === "CHANGES_REQUESTED" ? red("!") : gray("-");
      console.log(`  ${icon} ${r.author.login}: ${formatReview(r.state)}`);
    }
  }

  console.log();
}

function formatReview(state: string): string {
  switch (state) {
    case "APPROVED":
      return green("Approved");
    case "CHANGES_REQUESTED":
      return red("Changes Requested");
    case "REVIEW_REQUIRED":
      return yellow("Review Required");
    default:
      return gray(state);
  }
}
