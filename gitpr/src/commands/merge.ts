import { gh, ghJson } from "../gh";
import { bold, green, yellow, red, cyan } from "../format";

interface MergeOptions {
  method?: "squash" | "merge" | "rebase";
  delete?: boolean;
  admin?: boolean;
}

export function merge(prNumber: string, options: MergeOptions = {}): void {
  const num = parseInt(prNumber, 10);
  if (isNaN(num)) {
    console.error("Error: PR number must be a valid integer.");
    process.exit(1);
  }

  const method = options.method || "squash";
  const deleteBranch = options.delete !== false; // Default true

  // Check PR state first
  const pr = ghJson(`pr view ${num} --json state,title,mergeable,statusCheckRollup,reviewDecision`);

  if (pr.state !== "OPEN") {
    console.error(red(`PR #${num} is ${pr.state}, cannot merge.`));
    process.exit(1);
  }

  if (pr.mergeable === "CONFLICTING") {
    console.error(red(`PR #${num} has merge conflicts. Resolve them first.`));
    process.exit(1);
  }

  // Warn about failing checks
  if (pr.statusCheckRollup) {
    const failing = pr.statusCheckRollup.filter(
      (c: any) => c.conclusion === "FAILURE" || c.conclusion === "ERROR"
    );
    if (failing.length > 0) {
      console.log(yellow(`Warning: ${failing.length} check(s) failing.`));
    }
  }

  console.log(bold(`Merging PR #${num}: ${pr.title}`));
  console.log(cyan(`  Method: ${method}`));
  console.log(cyan(`  Delete branch: ${deleteBranch}`));
  console.log();

  let cmd = `pr merge ${num} --${method}`;
  if (deleteBranch) {
    cmd += " --delete-branch";
  }
  if (options.admin) {
    cmd += " --admin";
  }

  const result = gh(cmd);
  if (result) {
    console.log(result);
  }

  console.log(green(`PR #${num} merged successfully!`));
}
