export type CommitType =
  | 'feat'
  | 'fix'
  | 'docs'
  | 'style'
  | 'refactor'
  | 'perf'
  | 'test'
  | 'build'
  | 'ci'
  | 'chore'
  | 'revert'
  | 'other';

export interface ParsedCommit {
  hash: string;
  shortHash: string;
  author: string;
  email: string;
  date: string;
  isoDate: string;
  type: CommitType;
  scope: string | null;
  subject: string;
  body: string;
  breaking: boolean;
  raw: string;
}

export interface GroupedCommits {
  type: CommitType;
  label: string;
  emoji: string;
  commits: ParsedCommit[];
}

export type OutputFormat = 'markdown' | 'json' | 'plain';

export interface ChangelogOptions {
  range: string | null;
  format: OutputFormat;
  unreleased: boolean;
  write: boolean;
  outputFile: string;
  cwd: string;
  includeBody: boolean;
  noColor: boolean;
}

export const COMMIT_TYPE_META: Record<CommitType, { label: string; emoji: string; order: number }> = {
  feat:     { label: 'Features',              emoji: '\u2728', order: 0 },
  fix:      { label: 'Bug Fixes',             emoji: '\uD83D\uDC1B', order: 1 },
  perf:     { label: 'Performance',           emoji: '\u26A1', order: 2 },
  refactor: { label: 'Refactoring',           emoji: '\u267B\uFE0F',  order: 3 },
  docs:     { label: 'Documentation',         emoji: '\uD83D\uDCDA', order: 4 },
  test:     { label: 'Tests',                 emoji: '\uD83E\uDDEA', order: 5 },
  build:    { label: 'Build System',          emoji: '\uD83D\uDCE6', order: 6 },
  ci:       { label: 'CI/CD',                 emoji: '\uD83D\uDE80', order: 7 },
  style:    { label: 'Code Style',            emoji: '\uD83C\uDFA8', order: 8 },
  chore:    { label: 'Chores',                emoji: '\uD83D\uDD27', order: 9 },
  revert:   { label: 'Reverts',               emoji: '\u23EA', order: 10 },
  other:    { label: 'Other Changes',         emoji: '\uD83D\uDCDD', order: 11 },
};
