import { execSync } from "child_process";

export function git(args: string): string {
  try {
    return execSync(`git ${args}`, {
      encoding: "utf-8",
      maxBuffer: 10 * 1024 * 1024,
    }).trim();
  } catch (err: any) {
    if (err.stderr) {
      throw new Error(err.stderr.toString().trim());
    }
    throw err;
  }
}

export function gitSafe(args: string): string | null {
  try {
    return git(args);
  } catch {
    return null;
  }
}

export function getCurrentBranch(): string {
  return gitSafe("rev-parse --abbrev-ref HEAD") ?? "unknown";
}

export function isGitRepo(): boolean {
  return gitSafe("rev-parse --is-inside-work-tree") === "true";
}

export interface StashEntry {
  index: number;
  ref: string;
  branch: string;
  message: string;
  date: string;
  hash: string;
}

export function parseStashList(): StashEntry[] {
  const raw = gitSafe(
    'stash list --format="%gd||%gs||%ci||%H"'
  );
  if (!raw) return [];

  return raw.split("\n").filter(Boolean).map((line) => {
    const [ref, rawMessage, date, hash] = line.split("||");
    const index = parseInt(ref.replace("stash@{", "").replace("}", ""), 10);

    // Extract branch from message like "On branch-name: message"
    let branch = "unknown";
    let message = rawMessage;
    const branchMatch = rawMessage.match(/^(?:On |WIP on )([^:]+):\s*(.*)/);
    if (branchMatch) {
      branch = branchMatch[1];
      message = branchMatch[2] || rawMessage;
    }

    return { index, ref, branch, message, date, hash };
  });
}
