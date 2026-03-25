import { execSync, ExecSyncOptionsWithStringEncoding } from "child_process";

const EXEC_OPTS: ExecSyncOptionsWithStringEncoding = {
  encoding: "utf-8",
  maxBuffer: 10 * 1024 * 1024,
  stdio: ["pipe", "pipe", "pipe"],
};

export function gh(args: string): string {
  try {
    return execSync(`gh ${args}`, EXEC_OPTS).trim();
  } catch (err: any) {
    const stderr = err.stderr?.toString().trim() || err.message;
    throw new Error(`gh command failed: ${stderr}`);
  }
}

export function git(args: string): string {
  try {
    return execSync(`git ${args}`, EXEC_OPTS).trim();
  } catch (err: any) {
    const stderr = err.stderr?.toString().trim() || err.message;
    throw new Error(`git command failed: ${stderr}`);
  }
}

export function ghJson<T = any>(args: string): T {
  const raw = gh(args);
  return JSON.parse(raw);
}

export function getCurrentBranch(): string {
  return git("rev-parse --abbrev-ref HEAD");
}

export function getDefaultBranch(): string {
  try {
    const remote = gh("repo view --json defaultBranchRef --jq .defaultBranchRef.name");
    return remote || "main";
  } catch {
    return "main";
  }
}

export function getRepoSlug(): string {
  return gh("repo view --json nameWithOwner --jq .nameWithOwner");
}

export function branchToTitle(branch: string): string {
  return branch
    .replace(/^(feature|fix|bugfix|hotfix|chore|docs|refactor|test)\//i, "")
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

export function getCommitsSince(base: string): string[] {
  try {
    const log = git(`log ${base}..HEAD --pretty=format:%s`);
    return log ? log.split("\n").filter(Boolean) : [];
  } catch {
    return [];
  }
}
