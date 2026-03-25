import { gh, git, getCurrentBranch, getDefaultBranch, branchToTitle, getCommitsSince } from "../gh";
import { bold, green, cyan } from "../format";

interface CreateOptions {
  title?: string;
  body?: string;
  base?: string;
  draft?: boolean;
  reviewer?: string;
  label?: string;
}

export function create(options: CreateOptions = {}): void {
  const branch = getCurrentBranch();
  const base = options.base || getDefaultBranch();

  if (branch === base) {
    console.error(`Error: Cannot create PR from ${base} to ${base}. Switch to a feature branch first.`);
    process.exit(1);
  }

  // Push branch to remote if not already there
  try {
    git(`push -u origin ${branch}`);
    console.log(green(`Pushed ${branch} to origin`));
  } catch {
    // Branch may already be pushed
  }

  const title = options.title || branchToTitle(branch);
  const commits = getCommitsSince(base);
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

  console.log(bold("Creating PR..."));
  console.log(cyan(`  Title: ${title}`));
  console.log(cyan(`  Base:  ${base}`));
  console.log(cyan(`  Head:  ${branch}`));
  if (options.draft) console.log(cyan("  Mode:  Draft"));
  console.log();

  const result = gh(cmd);
  console.log(green("PR created successfully!"));
  console.log(result);
}

function generateBody(commits: string[], branch: string): string {
  const lines: string[] = [];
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

function escapeQuotes(s: string): string {
  return s.replace(/"/g, '\\"');
}
