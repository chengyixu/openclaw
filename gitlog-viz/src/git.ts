import { execSync } from 'child_process';

export interface CommitInfo {
  hash: string;
  shortHash: string;
  author: string;
  email: string;
  date: string;
  timestamp: number;
  subject: string;
  body: string;
  refs: string;
  parents: string;
}

export interface FileChange {
  file: string;
  additions: number;
  deletions: number;
  total: number;
}

export interface BranchInfo {
  name: string;
  current: boolean;
  lastCommit: string;
  lastCommitDate: string;
  upstream: string;
}

function git(cmd: string): string {
  try {
    return execSync(`git ${cmd}`, {
      encoding: 'utf-8',
      maxBuffer: 50 * 1024 * 1024,
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();
  } catch (e: any) {
    if (e.stderr && e.stderr.includes('not a git repository')) {
      console.error('Error: Not a git repository. Run this command inside a git repo.');
      process.exit(1);
    }
    throw e;
  }
}

export function getLog(opts: { since?: string; until?: string; maxCount?: number; search?: string } = {}): CommitInfo[] {
  const sep = '<<SEP>>';
  const end = '<<END>>';
  const format = [
    '%H', '%h', '%an', '%ae', '%aI', '%at', '%s', '%b', '%D', '%P'
  ].join(sep);

  let cmd = `log --format="${format}${end}"`;

  if (opts.since) cmd += ` --since="${opts.since}"`;
  if (opts.until) cmd += ` --until="${opts.until}"`;
  if (opts.maxCount) cmd += ` --max-count=${opts.maxCount}`;
  if (opts.search) cmd += ` --grep="${opts.search}" -i`;

  const raw = git(cmd);
  if (!raw) return [];

  return raw.split(end).filter(Boolean).map(line => {
    const parts = line.trim().split(sep);
    return {
      hash: parts[0] || '',
      shortHash: parts[1] || '',
      author: parts[2] || '',
      email: parts[3] || '',
      date: parts[4] || '',
      timestamp: parseInt(parts[5] || '0', 10),
      subject: parts[6] || '',
      body: parts[7] || '',
      refs: parts[8] || '',
      parents: parts[9] || '',
    };
  });
}

export function getLogGraph(opts: { since?: string; until?: string; maxCount?: number } = {}): string {
  let cmd = `log --graph --oneline --decorate --all --color=always`;
  if (opts.since) cmd += ` --since="${opts.since}"`;
  if (opts.until) cmd += ` --until="${opts.until}"`;
  if (opts.maxCount) cmd += ` --max-count=${opts.maxCount}`;
  return git(cmd);
}

export function getFileChanges(opts: { since?: string; until?: string } = {}): FileChange[] {
  let cmd = `log --numstat --format=""`;
  if (opts.since) cmd += ` --since="${opts.since}"`;
  if (opts.until) cmd += ` --until="${opts.until}"`;

  const raw = git(cmd);
  if (!raw) return [];

  const fileMap = new Map<string, { additions: number; deletions: number }>();

  raw.split('\n').filter(Boolean).forEach(line => {
    const parts = line.split('\t');
    if (parts.length === 3) {
      const adds = parts[0] === '-' ? 0 : parseInt(parts[0], 10);
      const dels = parts[1] === '-' ? 0 : parseInt(parts[1], 10);
      const file = parts[2];
      const existing = fileMap.get(file) || { additions: 0, deletions: 0 };
      existing.additions += adds;
      existing.deletions += dels;
      fileMap.set(file, existing);
    }
  });

  return Array.from(fileMap.entries())
    .map(([file, stats]) => ({
      file,
      additions: stats.additions,
      deletions: stats.deletions,
      total: stats.additions + stats.deletions,
    }))
    .sort((a, b) => b.total - a.total);
}

export function getBranches(): BranchInfo[] {
  const format = '%(refname:short)<<SEP>>%(HEAD)<<SEP>>%(objectname:short)<<SEP>>%(creatordate:relative)<<SEP>>%(upstream:short)';
  const raw = git(`branch -a --format="${format}"`);
  if (!raw) return [];

  return raw.split('\n').filter(Boolean).map(line => {
    const parts = line.split('<<SEP>>');
    return {
      name: parts[0] || '',
      current: (parts[1] || '').trim() === '*',
      lastCommit: parts[2] || '',
      lastCommitDate: parts[3] || '',
      upstream: parts[4] || '',
    };
  });
}

export function getBranchGraph(): string {
  return git('log --graph --oneline --decorate --all --color=always --max-count=60');
}

export function getTotalCommitCount(): number {
  try {
    return parseInt(git('rev-list --count HEAD'), 10);
  } catch {
    return 0;
  }
}

export function getFirstCommitDate(): string {
  try {
    return git('log --reverse --format="%aI" --max-count=1');
  } catch {
    return '';
  }
}

export function getCurrentBranch(): string {
  try {
    return git('branch --show-current');
  } catch {
    return 'unknown';
  }
}
