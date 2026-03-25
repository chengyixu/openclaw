import { execSync } from 'child_process';

export interface GitHubIssue {
  number: number;
  title: string;
  labels: string[];
}

export function getIssue(issueNumber: number): GitHubIssue {
  try {
    const raw = execSync(`gh issue view ${issueNumber} --json number,title,labels`, {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();
    const data = JSON.parse(raw);
    return {
      number: data.number,
      title: data.title,
      labels: (data.labels || []).map((l: any) => l.name),
    };
  } catch (err: any) {
    throw new Error(`Failed to fetch issue #${issueNumber}. Make sure 'gh' CLI is installed and authenticated.\n${err.stderr || err.message}`);
  }
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .substring(0, 60);
}

export function branchNameFromIssue(issue: GitHubIssue): string {
  const slug = slugify(issue.title);
  return `${issue.number}-${slug}`;
}
