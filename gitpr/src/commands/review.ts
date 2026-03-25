import { gh, ghJson } from "../gh";
import { bold, green, yellow, red, gray, cyan, blue, heading, checkColor } from "../format";

interface ReviewComment {
  author: { login: string };
  body: string;
  createdAt: string;
  path?: string;
  line?: number;
  diffHunk?: string;
}

interface CheckRun {
  name: string;
  status: string;
  conclusion: string;
  detailsUrl: string;
}

export function review(prNumber: string): void {
  const num = parseInt(prNumber, 10);
  if (isNaN(num)) {
    console.error("Error: PR number must be a valid integer.");
    process.exit(1);
  }

  // Get PR details
  const pr = ghJson(
    `pr view ${num} --json number,title,author,state,isDraft,body,headRefName,baseRefName,additions,deletions,changedFiles,reviewDecision,statusCheckRollup,reviews,comments`
  );

  console.log(heading(`PR #${num}: ${pr.title}`));
  console.log();

  // Basic info
  console.log(`${bold("Author:")}   ${pr.author.login}`);
  console.log(`${bold("State:")}    ${pr.isDraft ? gray("DRAFT") : pr.state}`);
  console.log(`${bold("Branch:")}   ${cyan(pr.headRefName)} -> ${cyan(pr.baseRefName)}`);
  console.log(`${bold("Changes:")}  ${green(`+${pr.additions}`)} ${red(`-${pr.deletions}`)} in ${pr.changedFiles} files`);
  console.log(`${bold("Review:")}   ${formatReviewDecision(pr.reviewDecision)}`);
  console.log();

  // Status checks
  if (pr.statusCheckRollup && pr.statusCheckRollup.length > 0) {
    console.log(bold("Status Checks:"));
    for (const check of pr.statusCheckRollup) {
      const name = check.name || check.context || "unknown";
      const status = check.conclusion || check.state || "unknown";
      const icon = statusIcon(status);
      console.log(`  ${icon} ${name} ${gray("—")} ${checkColor(status)}`);
    }
    console.log();
  }

  // Reviews
  if (pr.reviews && pr.reviews.length > 0) {
    console.log(bold("Reviews:"));
    for (const r of pr.reviews) {
      const icon = reviewIcon(r.state);
      console.log(`  ${icon} ${bold(r.author.login)} ${gray("—")} ${formatReviewState(r.state)}`);
      if (r.body) {
        console.log(`    ${gray(r.body.split("\n")[0])}`);
      }
    }
    console.log();
  }

  // Comments
  if (pr.comments && pr.comments.length > 0) {
    console.log(bold(`Comments (${pr.comments.length}):`));
    for (const c of pr.comments.slice(-5)) {
      console.log(`  ${bold(c.author.login)} ${gray(timeAgo(c.createdAt))}:`);
      const lines = c.body.split("\n").slice(0, 3);
      for (const line of lines) {
        console.log(`    ${line}`);
      }
      if (c.body.split("\n").length > 3) {
        console.log(gray("    ..."));
      }
      console.log();
    }
  }

  // Diff summary
  console.log(bold("Diff:"));
  try {
    const diff = gh(`pr diff ${num} --stat`);
    console.log(diff);
  } catch {
    console.log(gray("  Unable to fetch diff."));
  }
  console.log();
}

function formatReviewDecision(decision?: string): string {
  if (!decision) return gray("No reviews");
  switch (decision) {
    case "APPROVED":
      return green("Approved");
    case "CHANGES_REQUESTED":
      return red("Changes Requested");
    case "REVIEW_REQUIRED":
      return yellow("Review Required");
    default:
      return decision;
  }
}

function formatReviewState(state: string): string {
  switch (state) {
    case "APPROVED":
      return green("approved");
    case "CHANGES_REQUESTED":
      return red("requested changes");
    case "COMMENTED":
      return blue("commented");
    case "DISMISSED":
      return gray("dismissed");
    case "PENDING":
      return yellow("pending");
    default:
      return state;
  }
}

function statusIcon(status: string): string {
  switch (status.toUpperCase()) {
    case "SUCCESS":
    case "COMPLETED":
      return green("*");
    case "FAILURE":
    case "ERROR":
      return red("x");
    case "PENDING":
    case "IN_PROGRESS":
    case "QUEUED":
      return yellow("o");
    default:
      return gray("?");
  }
}

function reviewIcon(state: string): string {
  switch (state) {
    case "APPROVED":
      return green("*");
    case "CHANGES_REQUESTED":
      return red("!");
    case "COMMENTED":
      return blue(">");
    default:
      return gray("-");
  }
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}
