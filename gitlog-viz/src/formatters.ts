import { CommitInfo, FileChange, BranchInfo } from './git';
import { c, barChart } from './colors';
import Table from 'cli-table3';

export type OutputFormat = 'table' | 'json' | 'oneline';

export function formatCommitPretty(commit: CommitInfo): string {
  const lines: string[] = [];
  let refStr = '';
  if (commit.refs) {
    refStr = ` (${c.ref(commit.refs)})`;
  }
  lines.push(`${c.hash(commit.shortHash)}${refStr} ${c.subject(commit.subject)}`);
  lines.push(`  ${c.dim('Author:')} ${c.author(commit.author)} ${c.dim(`<${commit.email}>`)}`);
  lines.push(`  ${c.dim('Date:')}   ${c.date(formatDate(commit.date))}`);
  return lines.join('\n');
}

export function formatCommitOneline(commit: CommitInfo): string {
  let refStr = '';
  if (commit.refs) {
    refStr = ` ${c.ref(`(${commit.refs})`)}`;
  }
  return `${c.hash(commit.shortHash)}${refStr} ${commit.subject} ${c.dim(`- ${commit.author}, ${formatRelativeDate(commit.date)}`)}`;
}

export function formatCommitJSON(commits: CommitInfo[]): string {
  return JSON.stringify(commits.map(commit => ({
    hash: commit.hash,
    shortHash: commit.shortHash,
    author: commit.author,
    email: commit.email,
    date: commit.date,
    subject: commit.subject,
    refs: commit.refs || undefined,
  })), null, 2);
}

export function formatFileChangesTable(files: FileChange[], limit: number = 25): string {
  const table = new Table({
    head: [
      c.header('Rank'),
      c.header('File'),
      c.header('+Added'),
      c.header('-Deleted'),
      c.header('Total'),
      c.header('Activity'),
    ],
    colWidths: [6, 50, 10, 10, 10, 45],
    style: { head: [], border: ['gray'] },
  });

  const maxTotal = files.length > 0 ? files[0].total : 0;
  const top = files.slice(0, limit);

  top.forEach((f, i) => {
    table.push([
      c.dim(`#${i + 1}`),
      truncate(f.file, 48),
      c.added(`+${f.additions}`),
      c.deleted(`-${f.deletions}`),
      String(f.total),
      barChart(f.total, maxTotal, 40),
    ]);
  });

  return table.toString();
}

export function formatFileChangesJSON(files: FileChange[]): string {
  return JSON.stringify(files, null, 2);
}

export function formatBranchesTable(branches: BranchInfo[]): string {
  const table = new Table({
    head: [
      c.header(''),
      c.header('Branch'),
      c.header('Last Commit'),
      c.header('Date'),
      c.header('Upstream'),
    ],
    style: { head: [], border: ['gray'] },
  });

  branches.forEach(b => {
    const indicator = b.current ? c.success('\u25CF') : ' ';
    const nameColor = b.current ? c.branch : b.name.startsWith('remotes/') ? c.dim : c.info;
    table.push([
      indicator,
      nameColor(b.name),
      c.hash(b.lastCommit),
      c.date(b.lastCommitDate),
      b.upstream ? c.dim(b.upstream) : c.dim('-'),
    ]);
  });

  return table.toString();
}

export function formatBranchesJSON(branches: BranchInfo[]): string {
  return JSON.stringify(branches, null, 2);
}

function formatDate(isoDate: string): string {
  const d = new Date(isoDate);
  return d.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
  });
}

function formatRelativeDate(isoDate: string): string {
  const now = Date.now();
  const then = new Date(isoDate).getTime();
  const diff = now - then;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  const years = Math.floor(months / 12);
  return `${years}y ago`;
}

function truncate(str: string, len: number): string {
  if (str.length <= len) return str;
  return str.slice(0, len - 3) + '...';
}
