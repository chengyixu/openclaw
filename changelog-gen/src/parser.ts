import { execSync } from 'child_process';
import { ParsedCommit, CommitType, GroupedCommits, COMMIT_TYPE_META } from './types';

const CONVENTIONAL_REGEX = /^(\w+)(?:\(([^)]*)\))?(!)?:\s*(.+)$/;

const VALID_TYPES: Set<string> = new Set([
  'feat', 'fix', 'docs', 'style', 'refactor',
  'perf', 'test', 'build', 'ci', 'chore', 'revert',
]);

function git(args: string, cwd: string): string {
  try {
    return execSync(`git ${args}`, {
      cwd,
      encoding: 'utf-8',
      maxBuffer: 50 * 1024 * 1024,
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();
  } catch (err: any) {
    if (err.stderr) {
      throw new Error(`git error: ${err.stderr.toString().trim()}`);
    }
    throw err;
  }
}

export function getLatestTag(cwd: string): string | null {
  try {
    return git('describe --tags --abbrev=0', cwd);
  } catch {
    return null;
  }
}

export function getAllTags(cwd: string): string[] {
  try {
    const output = git('tag --sort=-version:refname', cwd);
    return output ? output.split('\n').filter(Boolean) : [];
  } catch {
    return [];
  }
}

export function getRepoName(cwd: string): string {
  try {
    const url = git('remote get-url origin', cwd);
    const match = url.match(/\/([^/]+?)(?:\.git)?$/);
    return match ? match[1] : 'unknown';
  } catch {
    return 'unknown';
  }
}

export function resolveRange(range: string | null, unreleased: boolean, cwd: string): string {
  if (range) {
    return range;
  }

  const latestTag = getLatestTag(cwd);

  if (unreleased && latestTag) {
    return `${latestTag}..HEAD`;
  }

  if (latestTag) {
    // From last tag to HEAD
    return `${latestTag}..HEAD`;
  }

  // No tags at all — return empty string meaning "all commits"
  return '';
}

export function parseGitLog(range: string, cwd: string): ParsedCommit[] {
  const DELIMITER = '---CHANGELOG_DELIM---';
  const COMMIT_SEP = '---CHANGELOG_COMMIT---';

  // %H = full hash, %h = short hash, %an = author, %ae = email,
  // %ad = date, %aI = ISO date, %s = subject, %b = body
  const format = `${COMMIT_SEP}%H${DELIMITER}%h${DELIMITER}%an${DELIMITER}%ae${DELIMITER}%ad${DELIMITER}%aI${DELIMITER}%s${DELIMITER}%b`;

  const cmd = range
    ? `log ${range} --pretty=format:"${format}" --date=short`
    : `log --pretty=format:"${format}" --date=short`;

  let output: string;
  try {
    output = git(cmd, cwd);
  } catch {
    return [];
  }

  if (!output) return [];

  const commits: ParsedCommit[] = [];
  const rawCommits = output.split(COMMIT_SEP).filter(Boolean);

  for (const raw of rawCommits) {
    const parts = raw.split(DELIMITER);
    if (parts.length < 7) continue;

    const [hash, shortHash, author, email, date, isoDate, subject, ...bodyParts] = parts;
    const body = bodyParts.join(DELIMITER).trim();

    const parsed = parseConventionalCommit(
      hash.trim(),
      shortHash.trim(),
      author.trim(),
      email.trim(),
      date.trim(),
      isoDate.trim(),
      subject.trim(),
      body,
    );

    commits.push(parsed);
  }

  return commits;
}

function parseConventionalCommit(
  hash: string,
  shortHash: string,
  author: string,
  email: string,
  date: string,
  isoDate: string,
  subject: string,
  body: string,
): ParsedCommit {
  const match = subject.match(CONVENTIONAL_REGEX);

  let type: CommitType = 'other';
  let scope: string | null = null;
  let commitSubject = subject;
  let breaking = false;

  if (match) {
    const [, rawType, rawScope, bang, msg] = match;
    type = VALID_TYPES.has(rawType) ? (rawType as CommitType) : 'other';
    scope = rawScope || null;
    commitSubject = msg;
    breaking = !!bang || body.includes('BREAKING CHANGE');
  } else {
    breaking = body.includes('BREAKING CHANGE');
  }

  return {
    hash,
    shortHash,
    author,
    email,
    date,
    isoDate,
    type,
    scope,
    subject: commitSubject,
    body,
    breaking,
    raw: subject,
  };
}

export function groupCommits(commits: ParsedCommit[]): GroupedCommits[] {
  const groups = new Map<CommitType, ParsedCommit[]>();

  for (const commit of commits) {
    const existing = groups.get(commit.type) || [];
    existing.push(commit);
    groups.set(commit.type, existing);
  }

  const result: GroupedCommits[] = [];

  for (const [type, typeCommits] of groups) {
    const meta = COMMIT_TYPE_META[type];
    result.push({
      type,
      label: meta.label,
      emoji: meta.emoji,
      commits: typeCommits,
    });
  }

  // Sort by defined order
  result.sort((a, b) => {
    return COMMIT_TYPE_META[a.type].order - COMMIT_TYPE_META[b.type].order;
  });

  return result;
}
