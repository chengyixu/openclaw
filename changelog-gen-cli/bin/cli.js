#!/usr/bin/env node
import { program } from 'commander';
import chalk from 'chalk';
import { execSync } from 'child_process';
import { writeFileSync, existsSync, readFileSync } from 'fs';

const COMMIT_TYPES = {
  feat:     { label: 'Features',          emoji: '✨' },
  fix:      { label: 'Bug Fixes',         emoji: '🐛' },
  perf:     { label: 'Performance',       emoji: '⚡' },
  refactor: { label: 'Refactoring',       emoji: '♻️' },
  docs:     { label: 'Documentation',     emoji: '📚' },
  test:     { label: 'Tests',             emoji: '✅' },
  build:    { label: 'Build System',      emoji: '🔧' },
  ci:       { label: 'CI/CD',             emoji: '🚀' },
  style:    { label: 'Code Style',        emoji: '💄' },
  chore:    { label: 'Chores',            emoji: '🔨' },
  revert:   { label: 'Reverts',           emoji: '⏪' },
  other:    { label: 'Other Changes',     emoji: '📝' },
};

function parseCommitLine(line) {
  // Format: <hash> <message>
  const spaceIdx = line.indexOf(' ');
  if (spaceIdx === -1) return null;
  const hash = line.slice(0, spaceIdx);
  const message = line.slice(spaceIdx + 1).trim();

  // Conventional commits: type(scope)!: description
  const match = message.match(/^(\w+)(?:\(([^)]+)\))?(!)?:\s*(.+)$/);
  if (match) {
    return {
      hash: hash.slice(0, 7),
      type: match[1].toLowerCase(),
      scope: match[2] || null,
      breaking: !!match[3],
      description: match[4].trim()
    };
  }
  return {
    hash: hash.slice(0, 7),
    type: 'other',
    scope: null,
    breaking: false,
    description: message
  };
}

function getGitLog(from, to) {
  const range = from ? `${from}..${to || 'HEAD'}` : (to || 'HEAD');
  try {
    const out = execSync(`git log ${range} --pretty=format:"%H %s" --no-merges`, { encoding: 'utf8' });
    return out.trim().split('\n').filter(Boolean);
  } catch {
    return [];
  }
}

function getLatestTag() {
  try {
    return execSync('git describe --tags --abbrev=0', { encoding: 'utf8' }).trim();
  } catch { return null; }
}

function getPreviousTag(currentTag) {
  try {
    const tags = execSync('git tag --sort=-version:refname', { encoding: 'utf8' })
      .trim().split('\n').filter(Boolean);
    const idx = tags.indexOf(currentTag);
    return idx >= 0 && idx + 1 < tags.length ? tags[idx + 1] : null;
  } catch { return null; }
}

function formatDate(d) {
  return d.toISOString().slice(0, 10);
}

function generateChangelog(commits, version, date) {
  const groups = {};
  const breaking = [];

  commits.forEach(c => {
    if (!c) return;
    if (c.breaking) breaking.push(c);
    const type = COMMIT_TYPES[c.type] ? c.type : 'other';
    (groups[type] = groups[type] || []).push(c);
  });

  let md = `## [${version}] - ${date}\n\n`;

  if (breaking.length > 0) {
    md += `### ⚠️ BREAKING CHANGES\n\n`;
    breaking.forEach(c => {
      const scope = c.scope ? `**${c.scope}:** ` : '';
      md += `- ${scope}${c.description} ([${c.hash}](../../commit/${c.hash}))\n`;
    });
    md += '\n';
  }

  const order = ['feat', 'fix', 'perf', 'refactor', 'docs', 'test', 'build', 'ci', 'style', 'chore', 'revert', 'other'];
  order.forEach(type => {
    if (!groups[type] || groups[type].length === 0) return;
    const info = COMMIT_TYPES[type];
    md += `### ${info.emoji} ${info.label}\n\n`;
    groups[type].forEach(c => {
      const scope = c.scope ? `**${c.scope}:** ` : '';
      md += `- ${scope}${c.description} ([${c.hash}](../../commit/${c.hash}))\n`;
    });
    md += '\n';
  });

  return md;
}

program
  .name('changelog-gen')
  .description('Generate a CHANGELOG.md from git log — groups commits by feat/fix/chore automatically')
  .version('1.0.0')
  .option('-o, --output <file>', 'Output file', 'CHANGELOG.md')
  .option('-v, --version-tag <tag>', 'Version tag for this entry (auto-detected if omitted)')
  .option('-f, --from <ref>', 'Start git ref (default: last tag)')
  .option('-t, --to <ref>', 'End git ref (default: HEAD)', 'HEAD')
  .option('--prepend', 'Prepend to existing CHANGELOG.md instead of overwriting')
  .option('--dry-run', 'Print to stdout without writing file')
  .action((opts) => {
    let from = opts.from;
    let versionLabel = opts.versionTag;

    if (!from) {
      const latestTag = getLatestTag();
      if (latestTag) {
        from = getPreviousTag(latestTag) || null;
        versionLabel = versionLabel || latestTag;
      }
    }

    if (!versionLabel) {
      try {
        const pkgRaw = readFileSync('package.json', 'utf8');
        const pkg = JSON.parse(pkgRaw);
        versionLabel = pkg.version || 'Unreleased';
      } catch {
        versionLabel = 'Unreleased';
      }
    }

    const logLines = getGitLog(from, opts.to);

    if (logLines.length === 0) {
      console.log(chalk.yellow('No commits found in the specified range.'));
      if (!from) {
        console.log(chalk.gray('Tip: Make sure you have commits or specify --from <ref>'));
      }
      process.exit(0);
    }

    const commits = logLines.map(parseCommitLine).filter(Boolean);
    const date = formatDate(new Date());
    const entry = generateChangelog(commits, versionLabel, date);

    const header = `# Changelog\n\nAll notable changes to this project will be documented in this file.\n\n`;

    if (opts.dryRun) {
      console.log(chalk.cyan('--- Changelog Preview ---\n'));
      console.log(entry);
      process.exit(0);
    }

    let finalContent;
    if (opts.prepend && existsSync(opts.output)) {
      const existing = readFileSync(opts.output, 'utf8');
      // Remove header if present to avoid duplication
      const withoutHeader = existing.replace(/^# Changelog\n[\s\S]*?(?=## |\n## )/, '');
      finalContent = header + entry + withoutHeader.trim() + '\n';
    } else {
      finalContent = header + entry;
    }

    writeFileSync(opts.output, finalContent, 'utf8');

    console.log(chalk.green(`\nChangelog written to: ${opts.output}`));
    console.log(chalk.white(`  Version: ${versionLabel}`));
    console.log(chalk.white(`  Date:    ${date}`));
    console.log(chalk.white(`  Commits: ${commits.length}`));
    console.log('');
  });

program.parse();
