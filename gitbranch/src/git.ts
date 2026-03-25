import { execSync } from 'child_process';

export function git(args: string, options?: { cwd?: string; allowFailure?: boolean }): string {
  try {
    return execSync(`git ${args}`, {
      encoding: 'utf-8',
      cwd: options?.cwd,
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();
  } catch (err: any) {
    if (options?.allowFailure) return '';
    throw new Error(`git ${args} failed: ${err.stderr || err.message}`);
  }
}

export function getDefaultBranch(): string {
  // Try to detect the default branch
  const remote = git('remote', { allowFailure: true });
  if (remote) {
    const head = git('symbolic-ref refs/remotes/origin/HEAD --short', { allowFailure: true });
    if (head) {
      return head.replace('origin/', '');
    }
  }
  // Fallback: check if main exists, otherwise master
  const branches = git('branch --list main master', { allowFailure: true });
  if (branches.includes('main')) return 'main';
  if (branches.includes('master')) return 'master';
  return 'main';
}

export function getCurrentBranch(): string {
  return git('rev-parse --abbrev-ref HEAD');
}

export interface BranchInfo {
  name: string;
  lastCommitDate: Date;
  lastCommitRelative: string;
  lastAuthor: string;
  isCurrent: boolean;
  isRemote: boolean;
}

export function listBranches(includeRemote: boolean = false): BranchInfo[] {
  const format = '%(refname:short)|%(committerdate:iso8601)|%(committerdate:relative)|%(authorname)|%(HEAD)';
  const args = includeRemote ? '--all' : '';
  const raw = git(`branch ${args} --format="${format}" --sort=-committerdate`);
  if (!raw) return [];

  return raw.split('\n').filter(Boolean).map((line) => {
    const [name, dateStr, relative, author, head] = line.split('|');
    return {
      name: name.trim(),
      lastCommitDate: new Date(dateStr),
      lastCommitRelative: relative,
      lastAuthor: author,
      isCurrent: head === '*',
      isRemote: name.startsWith('origin/') || name.startsWith('remotes/'),
    };
  });
}

export function getMergedBranches(baseBranch: string): string[] {
  const raw = git(`branch --merged ${baseBranch}`, { allowFailure: true });
  if (!raw) return [];
  return raw
    .split('\n')
    .map((b) => b.replace('*', '').trim())
    .filter((b) => b && b !== baseBranch);
}

export function deleteBranch(name: string, force: boolean = false): void {
  const flag = force ? '-D' : '-d';
  git(`branch ${flag} ${name}`);
}

export function renameBranch(oldName: string, newName: string): void {
  git(`branch -m ${oldName} ${newName}`);
}

export function getAheadBehind(branch: string, baseBranch: string): { ahead: number; behind: number } {
  const result = git(`rev-list --left-right --count ${baseBranch}...${branch}`, { allowFailure: true });
  if (!result) return { ahead: 0, behind: 0 };
  const [behind, ahead] = result.split('\t').map(Number);
  return { ahead: ahead || 0, behind: behind || 0 };
}

export function getBranchLastCommit(branch: string): { hash: string; message: string; author: string; date: string } {
  const format = '%H|%s|%an|%ar';
  const result = git(`log ${branch} -1 --format="${format}"`, { allowFailure: true });
  if (!result) return { hash: '', message: '', author: '', date: '' };
  const [hash, message, author, date] = result.split('|');
  return { hash, message, author, date };
}

export function createBranch(name: string, startPoint?: string): void {
  const args = startPoint ? `checkout -b ${name} ${startPoint}` : `checkout -b ${name}`;
  git(args);
}

export function switchBranch(name: string): void {
  git(`checkout ${name}`);
}
