import { execSync } from 'child_process';

export interface CommitInfo {
  hash: string;
  author: string;
  email: string;
  date: Date;
  message: string;
  filesChanged: number;
  insertions: number;
  deletions: number;
}

export interface FileChurn {
  file: string;
  changes: number;
  insertions: number;
  deletions: number;
  commits: number;
}

export interface GitOptions {
  since?: string;
  until?: string;
  branch?: string;
  cwd?: string;
}

function runGit(args: string, cwd?: string): string {
  try {
    return execSync(`git ${args}`, {
      cwd: cwd || process.cwd(),
      encoding: 'utf-8',
      maxBuffer: 50 * 1024 * 1024,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
  } catch (e: any) {
    if (e.stderr && e.stderr.includes('not a git repository')) {
      throw new Error('Not a git repository. Run commitviz inside a git repo.');
    }
    throw e;
  }
}

function buildDateArgs(opts: GitOptions): string {
  let args = '';
  if (opts.since) args += ` --since="${opts.since}"`;
  if (opts.until) args += ` --until="${opts.until}"`;
  return args;
}

export function getCommits(opts: GitOptions = {}): CommitInfo[] {
  const dateArgs = buildDateArgs(opts);
  const branchArg = opts.branch || '';

  // Use a delimiter that won't appear in commit messages
  const delim = '<<COMMITVIZ_DELIM>>';
  const format = `${delim}%H${delim}%an${delim}%ae${delim}%aI${delim}%s`;

  const raw = runGit(
    `log ${branchArg} --format="${format}" --shortstat${dateArgs}`,
    opts.cwd
  );

  const commits: CommitInfo[] = [];
  const lines = raw.split('\n');

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.startsWith(delim)) {
      i++;
      continue;
    }

    const parts = line.split(delim).filter(Boolean);
    if (parts.length < 5) {
      i++;
      continue;
    }

    const commit: CommitInfo = {
      hash: parts[0],
      author: parts[1],
      email: parts[2],
      date: new Date(parts[3]),
      message: parts[4],
      filesChanged: 0,
      insertions: 0,
      deletions: 0,
    };

    // Next non-empty line might be the --shortstat line
    i++;
    while (i < lines.length && lines[i].trim() === '') i++;

    if (i < lines.length && !lines[i].startsWith(delim)) {
      const statLine = lines[i].trim();
      const filesMatch = statLine.match(/(\d+) files? changed/);
      const insMatch = statLine.match(/(\d+) insertions?\(\+\)/);
      const delMatch = statLine.match(/(\d+) deletions?\(-\)/);
      if (filesMatch) commit.filesChanged = parseInt(filesMatch[1]);
      if (insMatch) commit.insertions = parseInt(insMatch[1]);
      if (delMatch) commit.deletions = parseInt(delMatch[1]);
      i++;
    }

    commits.push(commit);
  }

  return commits;
}

export function getFileChurn(opts: GitOptions = {}): FileChurn[] {
  const dateArgs = buildDateArgs(opts);
  const branchArg = opts.branch || '';

  const raw = runGit(
    `log ${branchArg} --numstat --format=""${dateArgs}`,
    opts.cwd
  );

  const fileMap = new Map<string, FileChurn>();

  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    const parts = trimmed.split('\t');
    if (parts.length < 3) continue;

    const [ins, del, file] = parts;
    if (!file || ins === '-') continue; // binary files show '-'

    const insertions = parseInt(ins) || 0;
    const deletions = parseInt(del) || 0;

    if (fileMap.has(file)) {
      const entry = fileMap.get(file)!;
      entry.insertions += insertions;
      entry.deletions += deletions;
      entry.changes += insertions + deletions;
      entry.commits += 1;
    } else {
      fileMap.set(file, {
        file,
        changes: insertions + deletions,
        insertions,
        deletions,
        commits: 1,
      });
    }
  }

  return Array.from(fileMap.values()).sort((a, b) => b.changes - a.changes);
}

export function getBranches(cwd?: string): string[] {
  const raw = runGit('branch --format="%(refname:short)"', cwd);
  return raw.split('\n').filter(Boolean);
}

export function getCompareCommits(
  rangeSpec: string,
  opts: GitOptions = {}
): CommitInfo[] {
  return getCommits({ ...opts, branch: rangeSpec });
}

export function isGitRepo(cwd?: string): boolean {
  try {
    runGit('rev-parse --is-inside-work-tree', cwd);
    return true;
  } catch {
    return false;
  }
}
