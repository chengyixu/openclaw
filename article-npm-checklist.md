# The npm Publishing Checklist: 20 Things to Do Before You Publish

Publishing an npm package feels deceptively simple. Run `npm publish`, wait three seconds, and your code is live for 30 million developers to install. But that simplicity hides a minefield. Publish your `node_modules` folder and your 2 KB utility balloons to 200 MB. Forget to set the `exports` field and half your users get cryptic import errors. Ship your `.env` file and your database credentials are on the public registry forever — npm does not allow you to truly delete published versions.

After publishing over 30 packages and making every mistake on this list at least once, I distilled the process into 20 non-negotiable checks. Print this out, tape it next to your monitor, or turn it into a GitHub Actions workflow. Your future self (and your users) will thank you.

---

## 1. Nail Your package.json Basics

Your `package.json` is your package's resume. Five fields matter most:

```json
{
  "name": "@yourscope/my-tool",
  "version": "1.0.0",
  "description": "A one-line description that shows up in npm search results",
  "keywords": ["cli", "developer-tools", "productivity"],
  "license": "MIT"
}
```

**Name**: Check availability with `npm search <name>` before you get attached. Scoped packages (`@scope/name`) avoid collisions and look more professional.

**Version**: Start at `1.0.0` if your API is stable. Use `0.x.y` if you expect breaking changes. Never publish `0.0.1` — it signals "I typed `npm init -y` and never looked at this file."

**Description**: This is your elevator pitch. It appears in `npm search`, on npmjs.com, and in IDE tooltips. Make every word count.

**Keywords**: npm search indexes these. Include the obvious ones, but also think about what problems your package solves, not just what it is.

**License**: MIT is the safe default. If you skip this, corporate users cannot adopt your package — their legal teams will flag it immediately.

## 2. Set the "files" Field

This is the single most impactful line in your `package.json`:

```json
{
  "files": ["dist", "bin", "README.md"]
}
```

The `files` field is a whitelist. Only the listed files and directories get published. Without it, npm publishes everything that is not in `.npmignore` or `.gitignore` — which often means your tests, source maps, fixture files, screenshots, and that 50 MB test video you forgot about.

Think of `files` as the inverse of `.npmignore`. Whitelisting is always safer than blacklisting because you cannot accidentally include something you forgot to exclude.

## 3. Add the "engines" Field

```json
{
  "engines": {
    "node": ">=18.0.0"
  }
}
```

If your code uses `fetch()` (Node 18+), `structuredClone` (Node 17+), or top-level `await` in ESM, you need to declare it. Without this field, users on older Node versions get mysterious runtime errors instead of a clear "unsupported engine" warning at install time.

Pair this with `"engineStrict": true` in your `.npmrc` to enforce it during development.

## 4. Write a README That Sells

Your README is your landing page. Every developer who finds your package will read it before deciding to install. Structure it like this:

```markdown
# package-name

One-line description.

[![npm version](https://img.shields.io/npm/v/package-name.svg)](https://npmjs.com/package/package-name)
[![downloads](https://img.shields.io/npm/dm/package-name.svg)](https://npmjs.com/package/package-name)

## Install

npm install package-name

## Quick Start

// 3-5 lines showing the most common use case

## API

// Document every public function

## License

MIT
```

Badges build trust — they show the package is maintained and popular. The install section should be copy-pasteable. The Quick Start should be runnable without reading anything else. The API docs should be exhaustive.

Skip the "Table of Contents" unless your README is over 500 lines. Skip the "Contributing" section unless you genuinely want contributions.

## 5. Add a LICENSE File

Having `"license": "MIT"` in `package.json` is not enough. You need an actual `LICENSE` file in your repository root. GitHub's license detection depends on it, and some compliance scanners only check for the file, not the `package.json` field.

Generate one instantly:

```bash
npx license MIT -o "Your Name" > LICENSE
```

## 6. Choose: .npmignore or "files" Whitelist

You have two mechanisms to control what gets published. Pick one — using both creates confusion.

**Recommended: `files` whitelist** (see item 2). It is explicit, auditable, and fail-safe.

If you must use `.npmignore`, know that it overrides `.gitignore` for publishing purposes. A common trap: you have `dist/` in `.gitignore` (good — don't commit build artifacts) but forget to remove it from `.npmignore` (bad — now your published package has no code).

My rule: use `files` in `package.json`, delete `.npmignore`, and never think about it again.

## 7. Test With npm pack

This is the most underused command in the npm CLI:

```bash
npm pack --dry-run
```

It shows you exactly what will be in your published tarball — every file, every directory, the total size. Run it before every publish. No exceptions.

Want to go further? Actually create and inspect the tarball:

```bash
npm pack
tar -tzf your-package-1.0.0.tgz
```

I have caught test fixtures, `.DS_Store` files, editor configs, and even a `.env` file this way. Three seconds of checking saves hours of damage control.

## 8. Add TypeScript Types

Even if your package is written in plain JavaScript, TypeScript users (now the majority of the npm ecosystem) need type definitions. You have three options:

**Option A: Write your package in TypeScript.** Generate declarations automatically:

```json
{
  "types": "./dist/index.d.ts",
  "scripts": {
    "build": "tsc --declaration"
  }
}
```

**Option B: Hand-write a `.d.ts` file.** For small packages, this takes five minutes and dramatically improves the user experience.

**Option C: Contribute to DefinitelyTyped.** This is the last resort — it means your types live in a separate repository and can drift out of sync.

The `types` (or `typings`) field in `package.json` tells the TypeScript compiler where to find your declarations. Without it, users get "Could not find a declaration file" errors.

## 9. Set "main", "module", and "exports"

This is where most packages break. The module resolution landscape in 2026 looks like this:

```json
{
  "main": "./dist/index.cjs",
  "module": "./dist/index.mjs",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.mjs",
      "require": "./dist/index.cjs"
    },
    "./utils": {
      "types": "./dist/utils.d.ts",
      "import": "./dist/utils.mjs",
      "require": "./dist/utils.cjs"
    }
  }
}
```

**`main`**: The CommonJS entry point. Still needed for Node.js `require()` and older bundlers.

**`module`**: The ESM entry point. Used by Webpack, Rollup, and other bundlers for tree-shaking.

**`exports`**: The modern, definitive entry point map. It supersedes `main` and `module` in Node.js 12.7+ and tells consumers exactly what subpaths are available. If you set `exports`, any path not listed becomes inaccessible — this is intentional and protects your internal code from being imported directly.

Put `types` first in each `exports` condition. TypeScript resolves conditions in order, and putting types first ensures proper resolution.

## 10. Test With npx

Before publishing, simulate the user experience:

```bash
npm pack
npm install -g ./your-package-1.0.0.tgz
your-cli-command --help
```

Or for non-CLI packages:

```bash
mkdir /tmp/test-pkg && cd /tmp/test-pkg
npm init -y
npm install /path/to/your-package-1.0.0.tgz
node -e "const pkg = require('your-package'); console.log(pkg)"
```

This catches missing files, broken shebang lines, and incorrect entry points that unit tests cannot find because they run against source, not the published artifact.

After publishing, verify with:

```bash
npx your-package@latest --version
```

## 11. Add a CHANGELOG

A `CHANGELOG.md` signals professionalism and makes upgrades predictable. Follow [Keep a Changelog](https://keepachangelog.com/) format:

```markdown
## [1.2.0] - 2026-03-20

### Added
- New `--verbose` flag for detailed output

### Fixed
- Crash when input file is empty (#42)
```

Automate it with tools like `conventional-changelog` or `changesets`. The key is that every version on npm should have a corresponding CHANGELOG entry so users know what changed before they upgrade.

## 12. Set Up prepublishOnly

```json
{
  "scripts": {
    "build": "tsc && node build.mjs",
    "test": "vitest run",
    "prepublishOnly": "npm run build && npm test"
  }
}
```

The `prepublishOnly` script runs automatically before `npm publish`. Use it to build your project and run tests. This guarantees you never publish broken or unbuilt code.

Do not use `prepublish` — its behavior is confusing (it also runs on `npm install`). Do not use `prepare` for this either — it runs on `npm install` too, which forces consumers to have your build tools installed. `prepublishOnly` runs exactly when its name suggests: only before publish.

## 13. Check Bundle Size

Your users care about bundle size, especially in frontend contexts. Check it before publishing:

```bash
npx bundlephobia your-package
```

Or visit [bundlephobia.com](https://bundlephobia.com) after publishing. Better yet, add a size badge to your README:

```markdown
[![bundle size](https://img.shields.io/bundlephobia/minzip/your-package)](https://bundlephobia.com/package/your-package)
```

Common size traps: depending on `lodash` instead of `lodash-es` or individual functions, bundling polyfills your users already have, including source maps in the published package.

If your utility package exceeds 10 KB minified + gzipped, investigate why. Use `npm pack` and inspect the tarball.

## 14. Verify No Secrets in Published Files

This is not hypothetical. Thousands of npm packages have leaked API keys, database connection strings, and private SSH keys. The npm registry is a public, permanent archive.

```bash
npm pack --dry-run 2>&1 | grep -iE '\.env|secret|key|credential|password|token|\.pem'
```

Better yet, use automated scanning:

```bash
npx secretlint "**/*"
```

Check for: `.env` files, `.npmrc` with auth tokens, SSH keys, AWS credentials, hardcoded API keys in source code, test fixtures with real data.

Remember: `npm unpublish` has a 72-hour window, and even then the tarball may be cached by mirrors. Treat every publish as permanent.

## 15. Test on a Clean Machine

Your package works on your machine because you have global dependencies, environment variables, and cached modules that mask missing dependencies. The real test is a clean environment.

The simplest approach:

```bash
# Create an isolated environment
docker run --rm -it node:20-slim bash
npm install your-package@latest
node -e "require('your-package')"
```

Or use CI. GitHub Actions gives you a clean VM on every push:

```yaml
- run: |
    npm pack
    cd /tmp && mkdir test && cd test
    npm init -y
    npm install $GITHUB_WORKSPACE/*.tgz
    node -e "require('your-package')"
```

This catches the most common publishing mistake: listing a dependency in `devDependencies` that should be in `dependencies`.

## 16. Set Repository, Bugs, and Homepage URLs

```json
{
  "repository": {
    "type": "git",
    "url": "https://github.com/you/your-package"
  },
  "bugs": {
    "url": "https://github.com/you/your-package/issues"
  },
  "homepage": "https://github.com/you/your-package#readme"
}
```

These fields power the links on your npmjs.com package page. Without them, users cannot find your source code, cannot file issues, and cannot read extended documentation. npm also uses the `repository` field to link to your GitHub for provenance verification.

## 17. Add the Funding Field

```json
{
  "funding": {
    "type": "github",
    "url": "https://github.com/sponsors/yourusername"
  }
}
```

Or for multiple funding sources:

```json
{
  "funding": [
    { "type": "github", "url": "https://github.com/sponsors/you" },
    { "type": "ko-fi", "url": "https://ko-fi.com/you" }
  ]
}
```

When users run `npm fund` in a project that depends on your package, they see your sponsorship link. This is low-effort, high-potential. Even small packages can generate sponsorship income if they are widely used. npm displays a funding notice after every install, so millions of developers see these links.

## 18. Create a GitHub Release

Your npm version and GitHub release should be synchronized:

```bash
# After npm publish
git tag v1.2.0
git push origin v1.2.0
gh release create v1.2.0 --title "v1.2.0" --notes "See CHANGELOG.md for details"
```

GitHub Releases serve a different audience than npm. They notify GitHub stargazers, appear in the repository's release feed, and allow you to attach binary assets. They also create a permanent, browsable snapshot of your code at that exact version.

Automate this with GitHub Actions so that tagging a release triggers both `npm publish` and `gh release create`.

## 19. Set Up npm Provenance

Provenance is the biggest trust improvement npm has shipped in years. It cryptographically links your published package to a specific commit in a specific repository, built by a specific CI pipeline:

```yaml
# .github/workflows/publish.yml
jobs:
  publish:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      id-token: write
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          registry-url: https://registry.npmjs.org
      - run: npm ci
      - run: npm publish --provenance
        env:
          NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}
```

The `--provenance` flag signs your package with Sigstore, producing a verifiable attestation. Users can confirm that the code on npm came from the commit they see on GitHub, built by CI — not from a compromised developer laptop.

After publishing with provenance, your package page on npmjs.com shows a green checkmark with a link to the exact source commit. This builds trust, especially for packages used in production.

## 20. Announce It

A published package with zero downloads is just code in a registry. You need to tell people about it.

**Dev.to**: Write a short post explaining what problem your package solves. Dev.to has a massive developer audience and surfaces new content aggressively.

**Twitter/X**: A concise tweet with a code snippet and a link to the npm page. Tag `@npmjs` for potential retweets.

**Reddit**: Post to r/node, r/javascript, or the subreddit for your package's domain. Be genuine — Reddit downvotes anything that smells like self-promotion. Frame it as "I built this to solve X, here's how it works."

**GitHub**: Star your own repo (yes, really — it seeds social proof), add topics, and write a compelling repository description.

**Newsletters**: Submit to JavaScript Weekly, Node Weekly, or niche newsletters in your domain.

The best announcement includes: what it does, why it exists, a code example, and a link. Skip the "I'm excited to announce" preamble. Developers want to see code.

---

## The Quick-Reference Checklist

Before you run `npm publish`, walk through this list:

- [ ] `name`, `version`, `description`, `keywords`, `license` are set
- [ ] `files` field whitelists only published files
- [ ] `engines` field declares Node.js version requirement
- [ ] README has badges, install instructions, usage, and API docs
- [ ] LICENSE file exists in repository root
- [ ] `.npmignore` is deleted (using `files` instead)
- [ ] `npm pack --dry-run` shows only intended files
- [ ] TypeScript types are included and `types` field is set
- [ ] `main`, `module`, and `exports` are configured correctly
- [ ] Package works when installed from tarball
- [ ] CHANGELOG.md documents all changes
- [ ] `prepublishOnly` script builds and tests
- [ ] Bundle size is reasonable
- [ ] No secrets in published files
- [ ] Package installs and works in a clean environment
- [ ] `repository`, `bugs`, and `homepage` URLs are set
- [ ] `funding` field points to sponsorship page
- [ ] Git tag and GitHub release match npm version
- [ ] Publishing via CI with `--provenance` flag
- [ ] Announcement posted to Dev.to, Twitter, Reddit

---

## Wrapping Up

Publishing to npm is a one-way door. You cannot unpublish after 72 hours, you cannot rename a package once people depend on it, and you cannot un-leak a secret once it hits the registry. The 20 checks in this list take maybe 30 minutes to implement the first time, and under a minute to verify on subsequent publishes.

The best packages on npm are not just good code. They are good code wrapped in good metadata, good documentation, good types, and good publishing hygiene. Follow this checklist, and your package will be in that top tier from day one.
