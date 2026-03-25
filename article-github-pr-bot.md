# How to Build a GitHub Bot That Automatically Reviews Pull Requests

**Target: Draft.dev ($300-500) / Honeybadger ($200) | ~2,800 words**

---

## Why Automate PR Reviews?

Code review is one of the highest-leverage activities in software engineering — and one of the most consistently bottlenecked. PRs sit unreviewed for days. Reviewers leave comments about style and naming while missing architectural concerns. Junior developers submit PRs that violate conventions they weren't told about.

A GitHub bot that automatically reviews PRs doesn't replace human reviewers. It handles the mechanical checks so humans can focus on what only humans can do: evaluating logic, design decisions, and business requirements.

This guide builds a PR review bot that:
- Comments on files that have no corresponding test file
- Flags functions exceeding a configurable complexity threshold
- Checks for common security anti-patterns (hardcoded secrets, `eval()`, unsafe deserialization)
- Posts a summary review with a pass/fail determination
- Runs via GitHub Actions with zero infrastructure to maintain

---

## The Architecture

```
PR opened/updated
      |
      v
GitHub Actions (Node.js)
      |
      +---> Download PR diff via GitHub API
      |
      +---> Run static analysis checks
      |         - Missing tests
      |         - Function complexity
      |         - Security patterns
      |
      +---> POST review comments via GitHub API
      |
      +---> POST summary review (APPROVE / REQUEST_CHANGES / COMMENT)
```

We use GitHub's REST API directly with `@octokit/rest`, no third-party analysis tools. Every check is code you own and can tune.

---

## Setting Up the Repository

### 1. Install Dependencies

```bash
npm init -y
npm install @octokit/rest
npm install --save-dev @types/node
```

### 2. Create the Workflow File

```yaml
# .github/workflows/pr-review.yml
name: Automated PR Review

on:
  pull_request:
    types: [opened, synchronize, reopened]

permissions:
  pull-requests: write
  contents: read

jobs:
  review:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0

      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'

      - run: npm ci

      - name: Run PR Review Bot
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
          PR_NUMBER: ${{ github.event.pull_request.number }}
          REPO_OWNER: ${{ github.repository_owner }}
          REPO_NAME: ${{ github.event.repository.name }}
          HEAD_SHA: ${{ github.event.pull_request.head.sha }}
        run: node scripts/pr-review-bot.js
```

GitHub Actions automatically provides `GITHUB_TOKEN` with write access to pull requests. No secrets to configure.

---

## The Bot: Core Structure

```js
// scripts/pr-review-bot.js
import { Octokit } from '@octokit/rest';
import { readFile } from 'fs/promises';
import { execSync } from 'child_process';

const octokit = new Octokit({ auth: process.env.GITHUB_TOKEN });

const owner = process.env.REPO_OWNER;
const repo = process.env.REPO_NAME;
const pull_number = parseInt(process.env.PR_NUMBER);
const commit_id = process.env.HEAD_SHA;

// Configuration — customize these for your project
const CONFIG = {
  maxFunctionLines: 50,
  maxFileLines: 300,
  requireTestsFor: ['src/', 'lib/'],
  testFilePatterns: ['.test.', '.spec.', '__tests__/'],
  securityPatterns: [
    { pattern: /process\.env\.\w+\s*\|\|\s*['"][^'"]{8,}['"]/, message: 'Possible hardcoded secret fallback' },
    { pattern: /\beval\s*\(/, message: 'Unsafe `eval()` usage detected' },
    { pattern: /JSON\.parse\(req\.body\)/, message: 'Unsafe JSON parse from request body — use a validated parser' },
    { pattern: /child_process\.exec\s*\(\s*`[^`]*\$\{/, message: 'Possible command injection via template literal' },
    { pattern: /password\s*[:=]\s*['"][^'"]+['"]/, message: 'Possible hardcoded password' },
  ],
};

async function main() {
  console.log(`Reviewing PR #${pull_number} in ${owner}/${repo}`);

  // Get the list of changed files
  const { data: files } = await octokit.pulls.listFiles({
    owner, repo, pull_number, per_page: 100
  });

  const comments = [];
  let hasBlockingIssues = false;

  for (const file of files) {
    if (file.status === 'removed') continue;
    if (!file.filename.endsWith('.js') && !file.filename.endsWith('.ts')) continue;

    const fileComments = await analyzeFile(file);
    comments.push(...fileComments);

    if (fileComments.some(c => c.blocking)) {
      hasBlockingIssues = true;
    }
  }

  // Check for missing tests
  const testComments = checkMissingTests(files);
  comments.push(...testComments);
  if (testComments.some(c => c.blocking)) hasBlockingIssues = true;

  // Post inline comments
  const reviewComments = comments
    .filter(c => c.path && c.line)
    .map(c => ({ path: c.path, line: c.line, body: c.body }));

  // Post the review
  const summary = buildSummary(comments, hasBlockingIssues);
  const event = hasBlockingIssues ? 'REQUEST_CHANGES' : 'COMMENT';

  await octokit.pulls.createReview({
    owner,
    repo,
    pull_number,
    commit_id,
    body: summary,
    event,
    comments: reviewComments,
  });

  console.log(`Review posted: ${event}`);
  if (hasBlockingIssues) process.exit(1); // Fail the check
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
```

---

## The Analysis Checks

### Check 1: Missing Test Files

```js
function checkMissingTests(files) {
  const comments = [];
  const changedFiles = files.map(f => f.filename);

  for (const file of changedFiles) {
    // Only check source files that should have tests
    const isSourceFile = CONFIG.requireTestsFor.some(prefix => file.startsWith(prefix));
    if (!isSourceFile) continue;

    // Skip if it's already a test file
    const isTestFile = CONFIG.testFilePatterns.some(p => file.includes(p));
    if (isTestFile) continue;

    // Check if a corresponding test file exists in the PR
    const hasTest = changedFiles.some(f => {
      return CONFIG.testFilePatterns.some(p => {
        // src/utils/parser.js → src/utils/parser.test.js or __tests__/parser.js
        const base = file.replace(/\.(js|ts)$/, '');
        return f.includes(base.split('/').pop()) && CONFIG.testFilePatterns.some(tp => f.includes(tp));
      });
    });

    if (!hasTest) {
      comments.push({
        path: file,
        line: null,
        body: `⚠️ **Missing test file**: \`${file}\` was modified but no corresponding test file was included in this PR. Please add or update tests.`,
        blocking: false, // warning, not blocking
      });
    }
  }

  return comments;
}
```

### Check 2: Function Complexity (Line Count)

```js
async function analyzeFile(file) {
  const comments = [];

  // Get file content from the PR's head commit
  let content;
  try {
    const { data } = await octokit.repos.getContent({
      owner, repo,
      path: file.filename,
      ref: commit_id,
    });
    content = Buffer.from(data.content, 'base64').toString('utf8');
  } catch {
    return []; // file might have been deleted in a force push
  }

  const lines = content.split('\n');

  // Check file length
  if (lines.length > CONFIG.maxFileLines) {
    comments.push({
      path: file.filename,
      line: lines.length,
      body: `📏 **File too long**: This file has ${lines.length} lines (limit: ${CONFIG.maxFileLines}). Consider splitting it into smaller modules.`,
      blocking: false,
    });
  }

  // Check function lengths
  const functionComments = analyzeFunctionLengths(file.filename, lines);
  comments.push(...functionComments);

  // Check security patterns
  const securityComments = analyzeSecurityPatterns(file.filename, lines);
  comments.push(...securityComments);

  return comments;
}

function analyzeFunctionLengths(filename, lines) {
  const comments = [];
  let functionStart = null;
  let functionName = null;
  let braceDepth = 0;

  const functionStartPattern = /(?:function\s+(\w+)|(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s*)?\([^)]*\)\s*=>|(?:async\s+)?(\w+)\s*\([^)]*\)\s*\{)/;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Detect function start
    const match = line.match(functionStartPattern);
    if (match && functionStart === null) {
      functionStart = i + 1; // 1-indexed
      functionName = match[1] || match[2] || match[3] || 'anonymous';
      braceDepth = 0;
    }

    if (functionStart !== null) {
      braceDepth += (line.match(/\{/g) || []).length;
      braceDepth -= (line.match(/\}/g) || []).length;

      if (braceDepth <= 0 && i > functionStart) {
        const length = i - functionStart + 1;
        if (length > CONFIG.maxFunctionLines) {
          comments.push({
            path: filename,
            line: i + 1, // end of function
            body: `📐 **Function too long**: \`${functionName}\` is ${length} lines (limit: ${CONFIG.maxFunctionLines}). Long functions are harder to test and reason about. Consider extracting helper functions.`,
            blocking: false,
          });
        }
        functionStart = null;
        functionName = null;
      }
    }
  }

  return comments;
}
```

### Check 3: Security Pattern Detection

```js
function analyzeSecurityPatterns(filename, lines) {
  const comments = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    for (const { pattern, message } of CONFIG.securityPatterns) {
      if (pattern.test(line)) {
        comments.push({
          path: filename,
          line: i + 1,
          body: `🔒 **Security concern**: ${message}\n\n\`\`\`\n${line.trim()}\n\`\`\``,
          blocking: true, // security issues block merge
        });
        break; // one comment per line
      }
    }
  }

  return comments;
}
```

---

## Building the Summary Review Comment

```js
function buildSummary(comments, hasBlockingIssues) {
  const blocking = comments.filter(c => c.blocking);
  const warnings = comments.filter(c => !c.blocking);

  const lines = [
    '## 🤖 Automated PR Review',
    '',
    hasBlockingIssues
      ? `❌ **${blocking.length} blocking issue(s) found** — please resolve before merging.`
      : `✅ **No blocking issues found.**`,
    '',
  ];

  if (blocking.length > 0) {
    lines.push('### Blocking Issues');
    for (const c of blocking) {
      lines.push(`- **${c.path}** (line ${c.line}): ${c.body.split('\n')[0].replace(/^[🔒⚠️📐📏]\s*\*\*[^*]+\*\*:\s*/, '')}`);
    }
    lines.push('');
  }

  if (warnings.length > 0) {
    lines.push(`### Warnings (${warnings.length})`);
    lines.push('These are non-blocking suggestions for code quality:');
    for (const c of warnings) {
      const location = c.path ? `\`${c.path}\`` : 'General';
      lines.push(`- ${location}: ${c.body.split('\n')[0].replace(/^[🔒⚠️📐📏]\s*\*\*[^*]+\*\*:\s*/, '')}`);
    }
    lines.push('');
  }

  if (blocking.length === 0 && warnings.length === 0) {
    lines.push('🎉 All automated checks passed!');
    lines.push('');
  }

  lines.push('---');
  lines.push('*This review was generated automatically. Human review is still required for logic and design concerns.*');

  return lines.join('\n');
}
```

---

## Making the Bot Configurable Per Repository

Rather than hardcoding `CONFIG`, read it from a `.pr-review.json` file in the repository root:

```js
async function loadConfig() {
  const defaults = {
    maxFunctionLines: 50,
    maxFileLines: 300,
    requireTestsFor: ['src/', 'lib/'],
    // ...
  };

  try {
    const { data } = await octokit.repos.getContent({
      owner, repo, path: '.pr-review.json', ref: commit_id
    });
    const repoConfig = JSON.parse(Buffer.from(data.content, 'base64').toString('utf8'));
    return { ...defaults, ...repoConfig };
  } catch {
    return defaults;
  }
}
```

Teams can opt into stricter or looser rules per repository without changing the bot.

---

## Handling Large PRs Gracefully

GitHub's `listFiles` endpoint returns max 100 files. For large PRs, paginate:

```js
async function getAllChangedFiles(pull_number) {
  const files = [];
  let page = 1;

  while (true) {
    const { data } = await octokit.pulls.listFiles({
      owner, repo, pull_number, per_page: 100, page
    });
    files.push(...data);
    if (data.length < 100) break;
    page++;
  }

  return files;
}
```

Also add a guard for very large PRs:

```js
if (files.length > 50) {
  await octokit.pulls.createReview({
    owner, repo, pull_number, commit_id,
    body: '⚠️ This PR has too many changed files (>50) for automated review. Please break it into smaller PRs.',
    event: 'COMMENT',
    comments: [],
  });
  return;
}
```

---

## Adding Custom Rules: Examples

### Check for Console.log in Production Code

```js
function checkConsoleLog(filename, lines) {
  const comments = [];
  for (let i = 0; i < lines.length; i++) {
    if (/console\.(log|debug|info)\s*\(/.test(lines[i]) && !lines[i].trim().startsWith('//')) {
      comments.push({
        path: filename,
        line: i + 1,
        body: '🪵 **Debug statement**: `console.log` left in production code. Use a proper logger (winston, pino) instead.',
        blocking: false,
      });
    }
  }
  return comments;
}
```

### Check PR Description Quality

```js
async function checkPRDescription() {
  const { data: pr } = await octokit.pulls.get({ owner, repo, pull_number });

  const issues = [];
  if (!pr.body || pr.body.trim().length < 50) {
    issues.push('PR description is too short (< 50 characters). Explain what this PR does and why.');
  }
  if (!pr.body?.includes('##') && !pr.body?.includes('- ')) {
    issues.push('PR description has no structure. Consider adding sections: What, Why, How to Test.');
  }

  return issues;
}
```

### Require Linked Issue

```js
async function checkLinkedIssue() {
  const { data: pr } = await octokit.pulls.get({ owner, repo, pull_number });
  const hasIssueRef = /(?:closes|fixes|resolves|refs)\s+#\d+/i.test(pr.body || '');
  if (!hasIssueRef) {
    return [{
      path: null, line: null,
      body: '🔗 **No linked issue**: This PR does not reference a GitHub issue. Add `Closes #123` to the description.',
      blocking: false,
    }];
  }
  return [];
}
```

---

## Preventing Bot Loops

If the bot comments on its own comments, you get infinite loops. Guard against it:

```js
// At the start of main()
const { data: currentUser } = await octokit.users.getAuthenticated();
if (process.env.GITHUB_ACTOR === currentUser.login) {
  console.log('Triggered by bot itself, skipping');
  process.exit(0);
}
```

When running via `GITHUB_TOKEN`, GitHub Actions' actor is `github-actions[bot]`. This check prevents re-review loops when the bot updates a PR.

---

## Testing Locally

```bash
# Set environment variables and run against a real PR
GITHUB_TOKEN=ghp_xxx \
REPO_OWNER=yourorg \
REPO_NAME=yourrepo \
PR_NUMBER=42 \
HEAD_SHA=abc123 \
node scripts/pr-review-bot.js
```

For unit testing the analysis functions, they're pure functions that take file content and return comments — easy to test in isolation:

```js
// pr-review-bot.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';

test('flags eval usage as security issue', () => {
  const lines = ['const result = eval(userInput);'];
  const comments = analyzeSecurityPatterns('test.js', lines);
  assert.equal(comments.length, 1);
  assert.equal(comments[0].blocking, true);
  assert.match(comments[0].body, /eval/);
});

test('does not flag eval in comments', () => {
  const lines = ['// eval is dangerous, never use it'];
  const comments = analyzeSecurityPatterns('test.js', lines);
  assert.equal(comments.length, 0);
});
```

---

## Conclusion

The bot we built does exactly what the best code review tools do: it's opinionated, configurable, and handles the mechanical checks that waste human reviewer time. The architecture is intentionally simple — a Node.js script, one npm package, one workflow file.

The most important customization is your `securityPatterns` array. Spend 30 minutes with your team writing patterns for the mistakes you actually see in your PRs. That investment pays off every time the bot catches one before it reaches production.

The full source is at [github.com/chengyixu/github-pr-review-bot](https://github.com/chengyixu/github-pr-review-bot).

---

*Wilson Xu is a software engineer who builds developer tools. He maintains several open-source Node.js packages and writes about automation and DX.*
