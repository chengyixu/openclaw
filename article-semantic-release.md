# Automate npm Publishing with semantic-release

Publishing npm packages by hand is a chore that invites mistakes. You bump the version, forget to update the changelog, tag the wrong commit, or publish from a dirty working tree. **semantic-release** eliminates every one of those problems by turning your Git history into the single source of truth for versioning, changelogs, and publishing.

In this guide you will set up semantic-release for a CLI tool project, learn the conventional-commit rules that drive automatic version bumps, wire everything into GitHub Actions, enable npm provenance, and extend the workflow to multi-package workspaces.

---

## What semantic-release Does

semantic-release reads commits since the last release, determines the next semantic version, generates release notes, publishes to npm, and creates a GitHub Release — all without human intervention.

The decision logic is simple:

| Commit prefix | Version bump | Example |
|---|---|---|
| `fix:` | Patch (1.0.0 -> 1.0.1) | `fix: handle empty input gracefully` |
| `feat:` | Minor (1.0.0 -> 1.1.0) | `feat: add --json output flag` |
| `BREAKING CHANGE` in footer or `!` after type | Major (1.0.0 -> 2.0.0) | `feat!: rewrite config format` |

Commits that do not match a recognized type (like `chore:` or `docs:`) produce no release at all, which means routine maintenance never triggers a spurious publish.

Under the hood semantic-release orchestrates a plugin pipeline: **verify conditions**, **analyze commits**, **verify release**, **generate notes**, **prepare**, **publish**, **add channel**, **success**, and **fail**. Each step is handled by a plugin, and the defaults cover 90 percent of real-world projects out of the box.

---

## Setup for CLI Tool Projects

Install semantic-release and its most useful plugins as dev dependencies:

```bash
npm install --save-dev semantic-release \
  @semantic-release/commit-analyzer \
  @semantic-release/release-notes-generator \
  @semantic-release/changelog \
  @semantic-release/npm \
  @semantic-release/github \
  @semantic-release/git
```

Create a `.releaserc.json` at the project root:

```json
{
  "branches": ["main"],
  "plugins": [
    "@semantic-release/commit-analyzer",
    "@semantic-release/release-notes-generator",
    ["@semantic-release/changelog", { "changelogFile": "CHANGELOG.md" }],
    "@semantic-release/npm",
    ["@semantic-release/git", {
      "assets": ["CHANGELOG.md", "package.json"],
      "message": "chore(release): ${nextRelease.version} [skip ci]\n\n${nextRelease.notes}"
    }],
    "@semantic-release/github"
  ]
}
```

The order matters. `commit-analyzer` decides whether a release is needed and what type. `release-notes-generator` builds the Markdown notes. `changelog` writes them to a file. `npm` bumps `package.json` and publishes. `git` commits the changed files back. `github` creates the GitHub Release with the generated notes attached.

For a CLI tool specifically, make sure your `package.json` includes the `bin` field pointing to your entry file and that the `files` array is correct so only production code ships:

```json
{
  "name": "my-cli",
  "bin": { "my-cli": "./bin/cli.js" },
  "files": ["bin", "lib"]
}
```

semantic-release will overwrite the `version` field automatically, so you can leave it at `"0.0.0-development"` during development.

---

## Conventional Commits: the Rules That Drive Everything

The entire system hinges on commit messages following the Conventional Commits specification. Every commit message must start with a **type**, an optional **scope** in parentheses, and a colon:

```
feat(parser): support YAML config files
fix: prevent crash on missing HOME variable
docs: add examples to README
chore: update dev dependencies
perf: cache parsed config between runs
```

A breaking change can be signaled two ways. The first is a `BREAKING CHANGE:` paragraph in the commit footer:

```
feat: switch to ESM-only distribution

BREAKING CHANGE: CommonJS require() is no longer supported. Use import instead.
```

The second is the `!` shorthand after the type (or type and scope):

```
feat!: drop Node 16 support
```

Either form triggers a major version bump.

If your team is inconsistent about commit messages, add **commitlint** with **husky** to enforce the format on every commit:

```bash
npm install --save-dev @commitlint/cli @commitlint/config-conventional husky
npx husky init
echo "npx --no -- commitlint --edit \$1" > .husky/commit-msg
```

Create `commitlint.config.js`:

```js
export default { extends: ['@commitlint/config-conventional'] };
```

Now malformed commit messages are rejected before they reach the remote, and semantic-release will always have clean data to analyze.

---

## GitHub Actions Integration

Create `.github/workflows/release.yml`:

```yaml
name: Release
on:
  push:
    branches: [main]

permissions:
  contents: write
  issues: write
  pull-requests: write
  id-token: write   # required for npm provenance

jobs:
  release:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0          # semantic-release needs full history
          persist-credentials: false

      - uses: actions/setup-node@v4
        with:
          node-version: 22
          registry-url: https://registry.npmjs.org

      - run: npm ci

      - run: npx semantic-release
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
          NPM_TOKEN: ${{ secrets.NPM_TOKEN }}
```

Two secrets are required. `GITHUB_TOKEN` is provided automatically by GitHub Actions. `NPM_TOKEN` must be a **granular access token** you generate at `npmjs.com > Access Tokens > Generate New Token > Granular Access Token`. Select "Read and write" for the packages you want to publish, then add it as a repository secret named `NPM_TOKEN`.

The `fetch-depth: 0` flag is critical. Without full Git history, semantic-release cannot compare commits against previous tags and will either skip the release or compute the wrong version.

---

## Auto-Generated Release Notes

The `@semantic-release/release-notes-generator` plugin produces structured Markdown grouped by commit type. A typical output looks like this:

```markdown
## 1.4.0 (2026-03-20)

### Features
* **parser:** support YAML config files (a1b2c3d)
* add --json output flag (d4e5f6a)

### Bug Fixes
* prevent crash on missing HOME variable (b7c8d9e)

### Performance Improvements
* cache parsed config between runs (f0a1b2c)
```

This is attached to the GitHub Release and written to `CHANGELOG.md` by the changelog plugin. The combination means your users can check the GitHub Releases page, read the CHANGELOG in the repo, or inspect the npm page — all three stay in sync automatically.

If you want to customize the grouping or add sections for `perf`, `refactor`, or `docs` commits, pass a `preset` or `presetConfig` to the release-notes-generator:

```json
["@semantic-release/release-notes-generator", {
  "presetConfig": {
    "types": [
      { "type": "feat", "section": "Features" },
      { "type": "fix", "section": "Bug Fixes" },
      { "type": "perf", "section": "Performance" },
      { "type": "refactor", "section": "Refactors", "hidden": false }
    ]
  }
}]
```

---

## npm Provenance

npm provenance links a published package back to the exact source commit and CI run that built it. Users can verify the package was not tampered with between your repository and the registry.

Enabling it is a one-line change. In your `.releaserc.json`, update the npm plugin:

```json
["@semantic-release/npm", { "npmPublish": true, "provenance": true }]
```

The `id-token: write` permission in the GitHub Actions workflow (already included above) is the other half. npm uses OpenID Connect to generate a signed attestation tying the package tarball to your GitHub Actions run.

Once published, users see a green "Provenance" badge on npmjs.com with a link to the exact workflow run. For CLI tools especially, where users execute your code directly, provenance builds trust.

---

## Multi-Package Releases with Workspaces

For monorepos containing multiple CLI tools or libraries, **semantic-release** does not natively understand npm workspaces. The community plugin **semantic-release-monorepo** or the newer **multi-semantic-release** fills the gap.

Install `multi-semantic-release`:

```bash
npm install --save-dev multi-semantic-release
```

Your workspace structure looks like this:

```
packages/
  cli-core/
    package.json
    .releaserc.json
  cli-plugin-auth/
    package.json
    .releaserc.json
  cli-plugin-deploy/
    package.json
    .releaserc.json
package.json          # root with "workspaces" field
```

Each sub-package has its own `.releaserc.json` with the same plugin stack. The root `package.json` declares:

```json
{
  "workspaces": ["packages/*"]
}
```

Replace the `npx semantic-release` step in your workflow with:

```yaml
- run: npx multi-semantic-release
  env:
    GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
    NPM_TOKEN: ${{ secrets.NPM_TOKEN }}
```

`multi-semantic-release` analyzes each package independently, detects which ones have releasable commits (using path-based filtering), bumps their versions, and publishes them in dependency order. If `cli-plugin-auth` depends on `cli-core`, and both have changes, `cli-core` publishes first and `cli-plugin-auth` gets the updated dependency range automatically.

One important detail: tag format. By default semantic-release creates tags like `v1.2.3`. In a monorepo each package needs a unique tag. Configure each sub-package's `.releaserc.json`:

```json
{
  "tagFormat": "${name}@${version}"
}
```

This produces tags like `cli-core@2.1.0` and `cli-plugin-auth@1.3.0`, keeping everything unambiguous.

---

## Practical Tips

**Dry-run first.** Run `npx semantic-release --dry-run` locally to see what version would be published and what notes would be generated without actually pushing anything.

**Protect main.** Require pull requests into `main` so that every merge commit is intentional. semantic-release runs on push to `main`, so a stray direct push can trigger an unintended release.

**Pre-release channels.** If you want beta releases from a `next` branch, extend the `branches` config:

```json
{
  "branches": [
    "main",
    { "name": "next", "prerelease": true }
  ]
}
```

Pushes to `next` will publish versions like `2.0.0-next.1` to the `next` npm dist-tag, keeping your `latest` tag stable.

**Pin your CI Node version.** semantic-release relies on Node APIs for Git operations. Mismatched Node versions across CI and local development can cause subtle issues with Git tag resolution. Pick a version, pin it, and move on.

---

## Conclusion

semantic-release turns your commit history into a fully automated release pipeline. You write conventional commits, push to `main`, and everything else — version bumps, changelogs, npm publishing, GitHub Releases, provenance attestations — happens without intervention. For CLI tool authors shipping frequently, this removes an entire category of busywork and eliminates the class of mistakes that come from manual publishing. Set it up once, and never think about `npm version` or `npm publish` again.
