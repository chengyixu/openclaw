import { gh, ghJson } from "../gh";
import { bold, green, cyan, gray } from "../format";

interface LinkOptions {
  issue: string;
  keyword?: string;
}

export function link(prNumber: string, options: LinkOptions): void {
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
    console.log(gray(`Note: Using custom keyword "${keyword}". Standard keywords: ${validKeywords.join(", ")}`));
  }

  // Get current PR body
  const pr = ghJson(`pr view ${num} --json body,title`);
  const currentBody = pr.body || "";

  // Check if already linked
  const linkText = `${keyword} #${issueNum}`;
  if (currentBody.includes(`#${issueNum}`)) {
    console.log(gray(`Issue #${issueNum} is already referenced in PR #${num}.`));
    return;
  }

  // Append link to body
  const newBody = currentBody.trim() + `\n\n${linkText}\n`;

  gh(`pr edit ${num} --body "${escapeQuotes(newBody)}"`);

  console.log(green(`Linked PR #${num} to issue #${issueNum}`));
  console.log(cyan(`  Added: ${linkText}`));
}

function escapeQuotes(s: string): string {
  return s.replace(/"/g, '\\"').replace(/\n/g, "\\n");
}
