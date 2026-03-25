import { ghJson } from "../gh";
import { bold, green, yellow, red, gray, cyan, table, heading, stateColor } from "../format";

interface PR {
  number: number;
  title: string;
  author: { login: string };
  state: string;
  isDraft: boolean;
  headRefName: string;
  createdAt: string;
  statusCheckRollup?: Array<{
    state: string;
    context?: string;
    name?: string;
  }>;
  reviewDecision?: string;
}

interface ListOptions {
  state?: string;
  author?: string;
  limit?: number;
  label?: string;
}

export function list(options: ListOptions = {}): void {
  const state = options.state || "open";
  const limit = options.limit || 30;

  let cmd = `pr list --state ${state} --limit ${limit} --json number,title,author,state,isDraft,headRefName,createdAt,statusCheckRollup,reviewDecision`;

  if (options.author) {
    cmd += ` --author ${options.author}`;
  }
  if (options.label) {
    cmd += ` --label "${options.label}"`;
  }

  const prs: PR[] = ghJson(cmd);

  if (prs.length === 0) {
    console.log(gray(`No ${state} pull requests found.`));
    return;
  }

  console.log(heading(`${state.toUpperCase()} Pull Requests (${prs.length})`));
  console.log();

  const rows: string[][] = [];
  rows.push([bold("#"), bold("Title"), bold("Author"), bold("Branch"), bold("Checks"), bold("Review"), bold("Age")]);

  for (const pr of prs) {
    const num = cyan(`#${pr.number}`);
    const title = pr.isDraft ? gray(pr.title) : pr.title;
    const author = pr.author.login;
    const branch = gray(truncate(pr.headRefName, 20));
    const checks = formatChecks(pr.statusCheckRollup);
    const review = formatReview(pr.reviewDecision);
    const age = timeAgo(pr.createdAt);

    rows.push([num, truncate(title, 45), author, branch, checks, review, gray(age)]);
  }

  console.log(table(rows));
  console.log();
}

function formatChecks(checks?: Array<{ state: string }>): string {
  if (!checks || checks.length === 0) return gray("--");

  const passed = checks.filter((c) => c.state === "SUCCESS" || c.state === "COMPLETED").length;
  const failed = checks.filter((c) => c.state === "FAILURE" || c.state === "ERROR").length;
  const pending = checks.filter((c) => c.state === "PENDING" || c.state === "IN_PROGRESS" || c.state === "QUEUED").length;

  if (failed > 0) return red(`${failed} failed`);
  if (pending > 0) return yellow(`${pending} pending`);
  if (passed > 0) return green(`${passed} passed`);
  return gray("--");
}

function formatReview(decision?: string): string {
  if (!decision) return gray("--");
  switch (decision) {
    case "APPROVED":
      return green("Approved");
    case "CHANGES_REQUESTED":
      return red("Changes");
    case "REVIEW_REQUIRED":
      return yellow("Pending");
    default:
      return gray(decision);
  }
}

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return s.slice(0, max - 1) + "\u2026";
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d`;
  const months = Math.floor(days / 30);
  return `${months}mo`;
}
