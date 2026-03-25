#!/usr/bin/env node
'use strict';

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

// Parse CLI arguments
function parseArgs(argv) {
  const args = {};
  for (const arg of argv.slice(2)) {
    if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      if (eq !== -1) {
        args[arg.slice(2, eq)] = arg.slice(eq + 1);
      } else {
        args[arg.slice(2)] = true;
      }
    }
  }
  return args;
}

// Run git command, return stdout or empty string on failure
function git(cmd) {
  try {
    return execSync(cmd, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
  } catch {
    return '';
  }
}

// Verify we're inside a git repo
function ensureGitRepo() {
  const result = git('git rev-parse --is-inside-work-tree');
  if (result !== 'true') {
    console.error('Error: Not inside a git repository.');
    process.exit(1);
  }
}

// Get the list of commits between from..to in format: "HASH SUBJECT"
function getCommits(from, to) {
  let range;
  if (from) {
    range = `${from}..${to}`;
  } else {
    range = to;
  }

  const log = git(`git log ${range} --oneline --no-merges`);
  if (!log) return [];

  return log.split('\n').map(line => {
    const spaceIdx = line.indexOf(' ');
    if (spaceIdx === -1) return null;
    return {
      hash: line.slice(0, spaceIdx),
      subject: line.slice(spaceIdx + 1).trim()
    };
  }).filter(Boolean);
}

// Conventional commit regex: type(scope)!: description
// Also handle types without scope and without breaking change marker
const CC_RE = /^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\([^)]*\))?(!)?\s*:\s*(.+)$/i;

// Categorise a single commit
function categorise(commit) {
  const m = commit.subject.match(CC_RE);
  if (!m) {
    return { type: 'other', scope: null, breaking: false, description: commit.subject, hash: commit.hash };
  }
  return {
    type: m[1].toLowerCase(),
    scope: m[2] ? m[2].slice(1, -1) : null,
    breaking: !!m[3],
    description: m[4].trim(),
    hash: commit.hash
  };
}

// Map commit types to changelog section titles
const SECTION_ORDER = [
  ['breaking', 'BREAKING CHANGES'],
  ['feat',     'Features'],
  ['fix',      'Bug Fixes'],
  ['perf',     'Performance Improvements'],
  ['refactor', 'Refactoring'],
  ['docs',     'Documentation'],
  ['build',    'Build System'],
  ['ci',       'CI/CD'],
  ['test',     'Tests'],
  ['style',    'Styles'],
  ['chore',    'Chores'],
  ['revert',   'Reverts'],
  ['other',    'Other Changes'],
];

// Group categorised commits by section key
function groupCommits(commits) {
  const groups = {};
  for (const c of commits) {
    const key = c.breaking ? 'breaking' : c.type;
    if (!groups[key]) groups[key] = [];
    groups[key].push(c);
  }
  return groups;
}

// Format a single entry line
function formatEntry(c) {
  const scope = c.scope ? `**${c.scope}:** ` : '';
  return `- ${scope}${c.description} (\`${c.hash}\`)`;
}

// Build the markdown body for one version block
function buildVersionBlock(version, date, groups) {
  const lines = [];
  lines.push(`## [${version}] - ${date}`);
  lines.push('');

  let hasContent = false;
  for (const [key, title] of SECTION_ORDER) {
    const items = groups[key];
    if (!items || items.length === 0) continue;
    hasContent = true;
    lines.push(`### ${title}`);
    lines.push('');
    for (const c of items) {
      lines.push(formatEntry(c));
    }
    lines.push('');
  }

  if (!hasContent) {
    lines.push('_No conventional commits found in this range._');
    lines.push('');
  }

  return lines.join('\n');
}

// Get today's date as YYYY-MM-DD
function today() {
  return new Date().toISOString().slice(0, 10);
}

// Determine a display version label from the --to ref
function resolveVersion(to) {
  // If to looks like a tag/version string, use it directly
  if (/^v?\d+\.\d+/.test(to)) return to;
  if (to === 'HEAD') {
    // Try to get the tag pointing at HEAD
    const tag = git('git describe --tags --exact-match HEAD 2>/dev/null');
    if (tag) return tag;
    // Fall back to short SHA
    const sha = git('git rev-parse --short HEAD');
    return sha || 'Unreleased';
  }
  return to;
}

// Read existing CHANGELOG if present (to prepend new section)
function readExistingChangelog(outputPath) {
  try {
    return fs.readFileSync(outputPath, 'utf8');
  } catch {
    return null;
  }
}

function printHelp() {
  console.log(`
changelog-gen — Generate CHANGELOG.md from conventional git commits

USAGE
  changelog-gen [options]

OPTIONS
  --from=<ref>        Start ref (tag, commit, branch). Default: first commit
  --to=<ref>          End ref. Default: HEAD
  --output=<file>     Output file path. Default: CHANGELOG.md
  --prepend           Prepend new section to existing file (default when file exists)
  --overwrite         Always overwrite output file
  --version           Print version
  --help              Show this help

EXAMPLES
  changelog-gen
  changelog-gen --from=v1.0.0 --to=HEAD
  changelog-gen --from=HEAD~20 --output=CHANGES.md
  changelog-gen --from=v1.0.0 --to=v2.0.0 --overwrite
`);
}

function main() {
  const args = parseArgs(process.argv);

  if (args.help || args.h) {
    printHelp();
    process.exit(0);
  }

  if (args.version || args.v) {
    const pkg = require('./package.json');
    console.log(pkg.version);
    process.exit(0);
  }

  ensureGitRepo();

  const from   = args.from   || null;
  const to     = args.to     || 'HEAD';
  const output = args.output || 'CHANGELOG.md';
  const overwrite = !!args.overwrite;

  const commits = getCommits(from, to);

  if (commits.length === 0) {
    console.warn('Warning: No commits found in the specified range.');
  }

  const categorised = commits.map(categorise);
  const groups = groupCommits(categorised);
  const version = resolveVersion(to);
  const date = today();

  const newSection = buildVersionBlock(version, date, groups);

  const header = '# Changelog\n\nAll notable changes to this project will be documented in this file.\n\nThe format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),\nand this project adheres to [Conventional Commits](https://www.conventionalcommits.org/).\n\n';

  let content;
  const outputPath = path.resolve(output);
  const existing = readExistingChangelog(outputPath);

  if (existing && !overwrite) {
    // Prepend new section after existing header if present
    const headerEnd = existing.indexOf('\n## ');
    if (headerEnd !== -1) {
      content = existing.slice(0, headerEnd + 1) + '\n' + newSection + existing.slice(headerEnd + 1);
    } else {
      content = existing + '\n' + newSection;
    }
  } else {
    content = header + newSection;
  }

  fs.writeFileSync(outputPath, content, 'utf8');

  const total = commits.length;
  const feats = (groups.feat || []).length;
  const fixes = (groups.fix || []).length;
  const breaking = (groups.breaking || []).length;

  console.log(`changelog-gen: wrote ${outputPath}`);
  console.log(`  ${total} commit(s) processed — ${feats} feat, ${fixes} fix, ${breaking} breaking change(s)`);
  if (from) {
    console.log(`  Range: ${from}..${to}`);
  } else {
    console.log(`  Range: (all commits)..${to}`);
  }
}

main();
