# Automating npm Package Releases with GitHub Actions and Semantic Versioning

**Target: Draft.dev ($300-500) / Smashing Magazine ($200-250) | ~2,800 words**

---

## The Release Problem Nobody Talks About

Releasing an npm package should take 30 seconds. In practice, it takes 30 minutes of ceremony: manually bumping versions, writing changelogs, running tests, building the package, publishing to npm, creating a GitHub release, and tagging the commit — in the right order, without forgetting a step.

This guide automates all of it using GitHub Actions, `semantic-release`, and conventional commits. After setup, releasing is a side effect of merging a PR. No manual steps. No forgotten changelogs. No accidental major version bumps.

---

## What We're Building

By the end of this guide, every merge to `main` will:

1. Analyze commit messages to determine version bump (patch/minor/major)
2. Update `package.json` version
3. Generate a `CHANGELOG.md` entry
4. Publish to npm
5. Create a GitHub Release with release notes
6. Create a Git tag

Hotfixes pushed to a `release/` branch will publish prerelease versions like `2.1.0-rc.1`.

---

## Conventional Commits: The Input Format

`semantic-release` parses your commit messages to decide what kind of version bump to apply. This requires commits to follow a structured format called Conventional Commits:

```
<type>(<scope>): <description>

[optional body]

[optional footer(s)]
```

The `type` drives the version bump:

| Commit Type | Version Bump | Example |
|-------------|-------------|---------|
| `fix:` | Patch (0.0.x) | `fix: handle null input in parse()` |
| `feat:` | Minor (0.x.0) | `feat: add batch processing support` |
| `feat!:` or `BREAKING CHANGE:` footer | Major (x.0.0) | `feat!: remove deprecated API` |
| `chore:`, `docs:`, `test:` | None | `docs: update README` |

This is the only convention your team needs to follow. Everything else is automated.

---

## Step 1: Set Up Your Repository

### Install semantic-release

```bash
npm install --save-dev semantic-release \
  @semantic-release/changelog \
  @semantic-release/git \
  @semantic-release/github \
  @semantic-release/npm
```

### Configure semantic-release

Create `.releaserc.json` in your project root:

```json
{
  "branches": [
    "main",
    { "name": "release/*", "prerelease": "rc" },
    { "name": "beta", "prerelease": true },
    { "name": "alpha", "prerelease": true }
  ],
  "plugins": [
    "@semantic-release/commit-analyzer",
    "@semantic-release/release-notes-generator",
    [
      "@semantic-release/changelog",
      {
        "changelogFile": "CHANGELOG.md"
      }
    ],
    [
      "@semantic-release/npm",
      {
        "npmPublish": true,
        "pkgRoot": "."
      }
    ],
    [
      "@semantic-release/git",
      {
        "assets": ["CHANGELOG.md", "package.json"],
        "message": "chore(release): ${nextRelease.version} [skip ci]\n\n${nextRelease.notes}"
      }
    ],
    "@semantic-release/github"
  ]
}
```

The `[skip ci]` in the release commit message prevents GitHub Actions from triggering another release cycle when the bot pushes the version bump.

---

## Step 2: Configure Secrets

You need two secrets in your GitHub repository:

**`NPM_TOKEN`**: Generate at npmjs.com → Account → Access Tokens → Generate New Token → Select "Automation". Automation tokens aren't affected by 2FA prompts in CI.

**`GITHUB_TOKEN`**: Automatically provided by GitHub Actions. No setup needed.

Add `NPM_TOKEN` at: `github.com/[owner]/[repo] → Settings → Secrets and variables → Actions → New repository secret`.

---

## Step 3: The GitHub Actions Workflow

```yaml
# .github/workflows/release.yml
name: Release

on:
  push:
    branches:
      - main
      - 'release/*'
      - beta
      - alpha

permissions:
  contents: write       # Create releases and tags
  issues: write         # Comment on resolved issues
  pull-requests: write  # Comment on merged PRs
  id-token: write       # For npm provenance (optional but recommended)

jobs:
  test:
    name: Test
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'

      - run: npm ci
      - run: npm test
      - run: npm run build --if-present

  release:
    name: Release
    needs: test
    runs-on: ubuntu-latest
    if: github.ref == 'refs/heads/main' || startsWith(github.ref, 'refs/heads/release/') || github.ref == 'refs/heads/beta'
    steps:
      - name: Checkout
        uses: actions/checkout@v4
        with:
          fetch-depth: 0  # Full history needed for semantic-release
          persist-credentials: false  # Use our own token for git push

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
          registry-url: 'https://registry.npmjs.org'

      - name: Install dependencies
        run: npm ci

      - name: Build
        run: npm run build --if-present

      - name: Release
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
          NPM_TOKEN: ${{ secrets.NPM_TOKEN }}
          NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}
        run: npx semantic-release
```

The `fetch-depth: 0` is critical — semantic-release needs the full git history to analyze all commits since the last release.

---

## Step 4: Enforce Commit Message Format

Automated versioning only works if your team writes conventional commits. Enforce it with a commit-msg hook.

Install `commitlint`:

```bash
npm install --save-dev @commitlint/cli @commitlint/config-conventional husky
```

Create `commitlint.config.js`:

```js
// commitlint.config.js
export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    // Customize if needed
    'type-enum': [
      2,
      'always',
      ['build', 'chore', 'ci', 'docs', 'feat', 'fix', 'perf', 'refactor', 'revert', 'style', 'test'],
    ],
    'subject-max-length': [2, 'always', 100],
  },
};
```

Set up the Git hook with Husky:

```bash
npx husky init
echo "npx --no -- commitlint --edit \$1" > .husky/commit-msg
chmod +x .husky/commit-msg
```

Add to `package.json`:

```json
{
  "scripts": {
    "prepare": "husky"
  }
}
```

Now a commit like `git commit -m "updated stuff"` will fail locally with a clear error message before it ever reaches the remote.

---

## Step 5: Add a PR Title Lint Check

Commits made via GitHub's "Squash and merge" use the PR title as the commit message. Lint the PR title too:

```yaml
# .github/workflows/pr-lint.yml
name: PR Lint

on:
  pull_request:
    types: [opened, edited, synchronize]

jobs:
  lint:
    name: Lint PR Title
    runs-on: ubuntu-latest
    steps:
      - uses: amannn/action-semantic-pull-request@v5
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        with:
          types: |
            fix
            feat
            docs
            style
            refactor
            perf
            test
            build
            ci
            chore
            revert
          requireScope: false
          subjectPattern: ^(?![A-Z]).+$
          subjectPatternError: |
            The subject "{subject}" starts with an uppercase character. Use lowercase.
```

This ensures every PR title is a valid conventional commit, so squash-merging always produces a correctly formatted commit.

---

## Understanding the Release Process

Here's what happens when you merge a PR:

```
Merge PR to main
      |
      v
GitHub Actions triggers
      |
      v
semantic-release analyzes commits since last tag
      |
      +-- No relevant commits? → Exit (no release)
      |
      +-- Commits found?
             |
             v
         Determine version bump:
         fix → 1.0.1
         feat → 1.1.0
         feat! → 2.0.0
             |
             v
         Generate CHANGELOG.md entry
             |
             v
         npm publish (with provenance)
             |
             v
         Git commit: "chore(release): 1.1.0 [skip ci]"
             |
             v
         GitHub Release created with notes
             |
             v
         Git tag: v1.1.0
```

---

## Handling Breaking Changes Correctly

A breaking change requires a major version bump. Conventional commits supports two syntaxes:

**Bang notation** (simplest):
```
feat!: remove support for Node.js 16

BREAKING CHANGE: Node.js 16 has reached EOL. Minimum required version is Node.js 18.
```

**Footer notation**:
```
feat: redesign configuration API

Migrated from flat config object to builder pattern for better type safety.

BREAKING CHANGE: Config.create() no longer accepts a plain object.
Migrate: `new Config({ timeout: 5000 })` → `Config.builder().timeout(5000).build()`
```

Both generate a major version bump. The `BREAKING CHANGE:` footer text appears verbatim in the release notes and CHANGELOG.

---

## Publishing Scoped Packages and Monorepos

### Scoped Public Packages

For `@yourscope/package-name`, configure public access in `.releaserc.json`:

```json
{
  "plugins": [
    ["@semantic-release/npm", {
      "npmPublish": true,
      "pkgRoot": ".",
      "publishConfig": {
        "access": "public"
      }
    }]
  ]
}
```

### Monorepos With Multiple Packages

For monorepos, use `multi-semantic-release` to release each package independently based on which files changed:

```bash
npm install --save-dev multi-semantic-release
```

```yaml
# .github/workflows/release.yml
- name: Release
  run: npx multi-semantic-release
  env:
    GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
    NPM_TOKEN: ${{ secrets.NPM_TOKEN }}
```

`multi-semantic-release` respects your workspace dependency graph — if `package-b` depends on `package-a`, and `package-a` releases a new version, `package-b` automatically bumps its dependency version.

---

## npm Provenance: Cryptographically Linking Packages to Source

Since npm 2023, you can publish packages with provenance — a signed attestation linking the published package to the exact GitHub Actions run that built it. Users can verify your package wasn't tampered with:

```bash
npm info your-package dist-tags.latest
# Shows provenance link in output
```

Enable it by adding `--provenance` to the publish command. `semantic-release` does this when `id-token: write` permission is set (which we already have in the workflow).

Your `package.json` should explicitly set the publish config:

```json
{
  "publishConfig": {
    "access": "public",
    "provenance": true
  }
}
```

---

## Dry Run Testing

Before going live, test your configuration with a dry run:

```bash
NPM_TOKEN=your_token GITHUB_TOKEN=your_token npx semantic-release --dry-run
```

This simulates the entire release process — showing what version would be released, what the CHANGELOG would contain, and what commits triggered it — without actually publishing anything.

---

## Debugging Common Issues

### "There are no relevant changes, so no new version is released"

This means no commits since the last tag match the `feat` or `fix` types. Check with:

```bash
git log $(git describe --tags --abbrev=0)..HEAD --oneline
```

If your commits are `chore:` or `docs:`, they intentionally don't trigger releases.

### Release Fails With "ENOCHANGELOG"

`@semantic-release/changelog` can't find your `CHANGELOG.md`. Create it first:

```bash
touch CHANGELOG.md
git add CHANGELOG.md
git commit -m "chore: add CHANGELOG.md"
```

### Bot Can't Push Version Commit

The workflow needs `contents: write` permission and the `persist-credentials: false` option on checkout. When both are set, `semantic-release` uses the `GITHUB_TOKEN` secret for authenticated git operations.

If using branch protection rules that require PR reviews, add `semantic-release-bot` to the bypass list in your branch protection settings.

---

## Custom Release Notes Format

Override the default release notes template:

```json
{
  "plugins": [
    [
      "@semantic-release/release-notes-generator",
      {
        "preset": "conventionalcommits",
        "presetConfig": {
          "types": [
            { "type": "feat", "section": "New Features" },
            { "type": "fix", "section": "Bug Fixes" },
            { "type": "perf", "section": "Performance Improvements" },
            { "type": "revert", "section": "Reverts" },
            { "type": "docs", "section": "Documentation", "hidden": false },
            { "type": "refactor", "section": "Code Refactoring", "hidden": false }
          ]
        }
      }
    ]
  ]
}
```

---

## The Payoff: What Your Workflow Looks Like After Setup

**Before** (manual release process):
1. Check out main, pull latest
2. Run `npm test` manually
3. Run `npm run build`
4. Edit `package.json`, bump version
5. Run `npm version` (or edit manually)
6. Update `CHANGELOG.md`
7. `git add -A && git commit -m "chore: release v1.2.3"`
8. `git push && git push --tags`
9. `npm publish`
10. Go to GitHub, create Release manually
11. Copy-paste changelog into release notes
12. Realize you forgot `--access public` for the scoped package
13. Republish with `npm deprecate` on the broken version
14. Total time: 20-40 minutes, ~3 mistakes per quarter

**After** (automated):
1. Merge PR
2. Total time: 0 minutes. Check Slack for the npm publish notification.

---

## Conclusion

Semantic release automation isn't just about saving time — it's about making releases so cheap that you release more often. Small, frequent releases reduce risk. Users get fixes faster. Breaking changes get explicit major version bumps. Your CHANGELOG writes itself.

The setup is about 45 minutes of work. The payoff is every release for the lifetime of the package. Start with a new project to build confidence in the workflow, then migrate existing packages one at a time.

The full setup described here is available as a template at [github.com/chengyixu/semantic-release-template](https://github.com/chengyixu/semantic-release-template).

---

*Wilson Xu maintains several open-source npm packages and writes about developer tooling, automation, and the Node.js ecosystem.*
