# Automated Versioning with Changesets for npm CLI Tools

If you maintain npm CLI tools, you know the pain: bumping versions by hand, writing changelog entries from memory, forgetting what changed between releases, and running `npm publish` at the wrong moment. Changesets eliminates all of that. It gives you a structured workflow where version bumps and changelogs are authored alongside your code, then applied automatically at release time.

This guide walks through the full setup — from installing the CLI to wiring up GitHub Actions for automated release PRs and publishing.

## The Problem Changesets Solves

Most npm maintainers version their packages one of two ways: they either bump the version manually in `package.json` before publishing, or they use `npm version patch|minor|major` and hope they picked the right level. Both approaches share the same flaw — the versioning decision happens at release time, disconnected from the code changes that motivated it.

Changesets flips this around. Every meaningful change gets a small markdown file (a "changeset") committed alongside the code. That file declares which packages are affected and whether the change is a patch, minor, or major bump. When you're ready to release, a single command consumes all pending changesets, calculates the correct version, generates a changelog entry, and bumps `package.json`. No guesswork, no forgotten changes.

For CLI tools specifically, this matters because your users install specific versions globally. A breaking change to a flag or command that slips out as a patch release will silently break their scripts. Changesets forces you to classify the impact at the moment you write the code, when context is fresh.

## Setup: Installing @changesets/cli

Start by adding the CLI to your project:

```bash
npm install -D @changesets/cli
```

Then initialize it:

```bash
npx changeset init
```

This creates a `.changeset` directory at your project root with two files:

- `config.json` — configuration for how changesets behaves
- `README.md` — a brief explainer (safe to delete)

The default `config.json` looks like this:

```json
{
  "$schema": "https://unpkg.com/@changesets/config@3/schema.json",
  "changelog": "@changesets/cli/changelog",
  "commit": false,
  "fixed": [],
  "linked": [],
  "access": "restricted",
  "baseBranch": "main",
  "updateInternalDependencies": "patch",
  "ignore": []
}
```

For a public npm CLI tool, change `"access"` to `"public"`. If your default branch is `master`, update `"baseBranch"` accordingly. The rest of the defaults are sensible for single-package repos.

Add these scripts to your `package.json`:

```json
{
  "scripts": {
    "changeset": "changeset",
    "version": "changeset version",
    "release": "changeset publish"
  }
}
```

## Adding Changesets During Development

Whenever you make a change that should appear in the changelog and affect the version number, run:

```bash
npx changeset
```

The CLI walks you through three prompts:

1. **Which packages?** — In a single-package repo, it auto-selects yours.
2. **Bump type?** — Choose `patch`, `minor`, or `major`.
3. **Summary** — Write a one-line description of the change.

This generates a markdown file in `.changeset/` with a random name like `bright-wolves-dance.md`:

```markdown
---
"my-cli-tool": minor
---

Add --json flag for machine-readable output
```

Commit this file with your PR. The changeset travels with the code, so reviewers can see not just what changed but how it should be versioned. This is where the real value lies — version classification becomes part of code review.

A few practical guidelines:

- **One changeset per logical change.** If a PR adds a feature and fixes a bug, create two changesets.
- **Not every commit needs one.** Internal refactors, test additions, and documentation updates don't need changesets unless they affect the published package.
- **Major bumps deserve detail.** For breaking changes, write a multi-line summary with migration instructions. The content becomes your changelog entry verbatim.

```markdown
---
"my-cli-tool": major
---

Rename --output flag to --format

Migration: replace `--output json` with `--format json` in your scripts.
```

## Versioning: Applying Changesets

When you're ready to cut a release, run:

```bash
npx changeset version
```

This command does three things:

1. Reads all pending changeset files in `.changeset/`.
2. Calculates the highest applicable bump (if you have two patches and one minor, the result is a minor bump).
3. Updates `package.json` with the new version, writes the `CHANGELOG.md` entry, and deletes the consumed changeset files.

After running it, you'll see changes to:

- `package.json` — version bumped
- `CHANGELOG.md` — new entry prepended
- `.changeset/` — consumed files removed

Review the diff. If something looks wrong, the changeset files are just markdown — edit them before running `version` again. Once satisfied, commit the result and publish.

## Auto-Generated CHANGELOG.md

The changelog that Changesets produces is clean and grouped by version:

```markdown
# my-cli-tool

## 2.1.0

### Minor Changes

- Add --json flag for machine-readable output

### Patch Changes

- Fix crash when config file is missing
- Improve error message for invalid arguments

## 2.0.0

### Major Changes

- Rename --output flag to --format

  Migration: replace `--output json` with `--format json` in your scripts.
```

Each entry is pulled directly from your changeset summaries, so the quality of your changelog is exactly the quality of your changeset descriptions. Write them for your users, not for yourself.

You can customize the changelog format by swapping the `"changelog"` value in `config.json`. The `@changesets/changelog-github` package adds links to PRs and contributors automatically:

```bash
npm install -D @changesets/changelog-github
```

```json
{
  "changelog": ["@changesets/changelog-github", { "repo": "your-org/your-repo" }]
}
```

Now each changelog entry includes `(#42 by @username)` style attribution — useful for open-source projects with multiple contributors.

## GitHub Actions: Auto-Create Release PRs

The real power of Changesets emerges when you automate it with CI. The official `changesets/action` GitHub Action watches for merged changesets on your main branch and automatically opens a "Version Packages" PR that applies all pending version bumps.

Create `.github/workflows/release.yml`:

```yaml
name: Release

on:
  push:
    branches:
      - main

concurrency: ${{ github.workflow }}-${{ github.ref }}

jobs:
  release:
    name: Release
    runs-on: ubuntu-latest
    permissions:
      contents: write
      pull-requests: write
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          registry-url: "https://registry.npmjs.org"

      - run: npm ci

      - name: Create Release PR or Publish
        uses: changesets/action@v1
        with:
          publish: npm run release
          title: "chore: version packages"
          commit: "chore: version packages"
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
          NPM_TOKEN: ${{ secrets.NPM_TOKEN }}
```

Here's the workflow in practice:

1. You merge PRs that include changeset files.
2. The action detects pending changesets and opens (or updates) a PR titled "chore: version packages." This PR contains the `package.json` bump, the updated `CHANGELOG.md`, and the deleted changeset files.
3. When you merge that PR, the action runs `npm run release`, which calls `changeset publish` to push the new version to npm.

This gives you a two-step release process: merge your feature PRs freely, then merge the release PR when you're ready to publish. The release PR accumulates changes, so you can batch multiple features into a single release or merge it immediately for hotfixes.

Set your `NPM_TOKEN` as a repository secret. Generate one with `npm token create` — use a granular, automation-scoped token for security.

## Publishing Workflow

With the GitHub Action in place, your day-to-day workflow becomes:

1. Write code on a feature branch.
2. Run `npx changeset` and commit the changeset file with your changes.
3. Open a PR. Reviewers see the changeset and can validate the bump level.
4. Merge the PR. The action opens or updates the release PR.
5. Merge the release PR when ready. The action publishes to npm.

For manual publishing (without CI), the flow is:

```bash
npx changeset version   # apply pending changesets
git add -A && git commit -m "chore: version packages"
npm publish              # push to registry
git push --follow-tags
```

If your CLI tool has a build step, make sure your `prepublishOnly` script runs the build:

```json
{
  "scripts": {
    "prepublishOnly": "npm run build"
  }
}
```

## Monorepo Support

If you maintain multiple CLI tools in a monorepo, Changesets handles cross-package versioning natively. When you run `npx changeset`, you select which packages are affected, and each gets its own bump level.

Two key config options for monorepos:

**`linked`** — Packages that should always share the same version number. If any linked package gets a minor bump, they all do:

```json
{
  "linked": [["@myorg/cli-core", "@myorg/cli-plugin-auth"]]
}
```

**`fixed`** — Stricter than linked. All packages in a fixed group are versioned and published together, even if only one changed:

```json
{
  "fixed": [["@myorg/cli", "@myorg/cli-utils"]]
}
```

For most CLI tool monorepos, `linked` is the right choice. Your core package and its plugins stay on the same major version, but individual packages can still publish independent patch releases.

The GitHub Action works identically in monorepos — it batches all package bumps into a single release PR and publishes each updated package when merged.

## Conclusion

Changesets moves versioning from an afterthought to a first-class part of your development workflow. For CLI tools, where version mismatches cause real user pain, this discipline pays off immediately. The setup cost is fifteen minutes. The return is every future release shipping with an accurate version bump, a complete changelog, and zero manual steps between merge and publish.

Install it, add a changeset to your next PR, and let the automation handle the rest.
