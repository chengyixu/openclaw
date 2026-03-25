# npm Workspaces for CLI Tool Collections: A Practical Guide

Managing a growing collection of CLI tools as separate repositories quickly becomes a nightmare. You end up duplicating configuration, fighting version mismatches, and losing hours to context-switching between repos. npm workspaces solve this by letting you manage dozens — even hundreds — of packages inside a single repository, with shared dependencies and unified scripts.

This guide walks through setting up npm workspaces for a real-world CLI tool collection, covering everything from initial configuration to publishing, dependency resolution, and the pitfalls that documentation glosses over.

## What Are npm Workspaces?

npm workspaces, introduced in npm v7, let you manage multiple packages within a single top-level root package. Each package lives in its own directory with its own `package.json`, but they all share a single `node_modules` tree at the root.

The result: one `npm install` handles every package's dependencies. One git repo. One CI pipeline. One place to manage tooling like ESLint, Prettier, and TypeScript.

For a CLI tool collection, this is transformative. Instead of 50 repositories with 50 separate CI configs, you get one monorepo where adding a new tool takes seconds.

## Setting Up the Workspace

Start with a root `package.json` that declares your workspace directories:

```json
{
  "name": "my-cli-tools",
  "private": true,
  "workspaces": [
    "packages/*"
  ]
}
```

The `private: true` field is critical — it prevents accidentally publishing your root package. The `workspaces` array accepts glob patterns, so `packages/*` matches every directory inside `packages/`.

Create your first tool:

```bash
mkdir -p packages/my-first-tool
cd packages/my-first-tool
npm init -y
```

Give it a `bin` field in its `package.json`:

```json
{
  "name": "my-first-tool",
  "version": "1.0.0",
  "bin": {
    "my-first-tool": "./index.js"
  }
}
```

Run `npm install` from the root. npm will symlink every workspace package into the root `node_modules`, making cross-package imports work automatically.

## Shared Dependencies Across 50+ Tools

When you have dozens of CLI tools, many will depend on the same packages — `commander` for argument parsing, `chalk` for colored output, `ora` for spinners. Without workspaces, each tool installs its own copy. With workspaces, npm hoists shared dependencies to the root `node_modules`.

If 40 of your 50 tools use `chalk@5.3.0`, npm installs it once at the root. Any tool that `require`s or `import`s it resolves to that single copy. This slashes install times and disk usage.

To add a dependency to a specific workspace:

```bash
npm install commander -w packages/my-first-tool
```

To add a shared dev dependency at the root (available to all packages):

```bash
npm install --save-dev eslint -w .
```

For a large collection, structure your shared dependencies deliberately. Put linting, testing, and build tools at the root. Put runtime dependencies in individual packages so their `package.json` files accurately reflect what gets installed when a user runs `npm install my-first-tool`.

## Running Scripts Across All Packages

One of the strongest features of workspaces is running scripts across every package in a single command:

```bash
# Run the "build" script in every workspace that has one
npm run build --workspaces

# Run tests across all packages, but don't stop on first failure
npm run test --workspaces --if-present

# Run a script in a specific workspace
npm run lint -w packages/my-first-tool
```

The `--if-present` flag is essential for heterogeneous collections. Not every CLI tool needs a build step — some are plain JavaScript files. Without `--if-present`, npm throws an error when a workspace lacks the specified script.

For CI pipelines, combine workspace scripts with npm's `--workspace` filter:

```bash
# Only test packages that changed (combine with git diff)
CHANGED=$(git diff --name-only HEAD~1 | grep '^packages/' | cut -d/ -f2 | sort -u)
for pkg in $CHANGED; do
  npm test -w "packages/$pkg" --if-present
done
```

This keeps CI fast even as your collection grows past 50 packages.

## Publishing Individual Packages

Each workspace package publishes independently. From the root:

```bash
# Publish a single tool
npm publish -w packages/my-first-tool

# Publish all packages (be careful with this)
npm publish --workspaces
```

Before publishing, verify each package's `package.json` includes the right fields:

- `name` — scoped (`@myorg/tool-name`) or unscoped
- `version` — follow semver
- `files` — whitelist what gets published (don't ship tests or docs)
- `bin` — maps command names to entry points
- `engines` — specify minimum Node.js version

A common pattern for CLI collections is to use a shared scope:

```json
{
  "name": "@mytoolkit/websnap",
  "version": "2.1.0",
  "files": ["index.js", "lib/"],
  "bin": { "websnap": "./index.js" }
}
```

Use `npm pack -w packages/my-first-tool` to inspect what will be published before pushing to the registry. This catches accidentally included `node_modules` or config files.

## Hoisting and Dependency Resolution

npm workspaces use a hoisting strategy: dependencies are installed at the highest possible level in the `node_modules` tree. If two packages depend on `chalk@5.x`, one copy lives at the root. If one needs `chalk@4.x` and another `chalk@5.x`, npm installs the more common version at the root and nests the other inside the specific package's `node_modules`.

This mostly works transparently, but there are edge cases:

**Peer dependencies** can cause unexpected nesting. If package A depends on `react@18` and package B on `react@17`, both get nested rather than hoisted, which bloats `node_modules`.

**Native modules** with postinstall scripts can behave unpredictably when hoisted. If a tool depends on a native addon, test that it resolves correctly from the workspace directory, not just the root.

**Phantom dependencies** are the sneakiest issue. Because npm hoists aggressively, a package can accidentally `require` a module it doesn't explicitly depend on — it works locally because another workspace caused it to be hoisted, but breaks when the package is installed standalone. Always test your packages in isolation before publishing:

```bash
# Create a temp directory and install your package from the registry
mkdir /tmp/test-install && cd /tmp/test-install
npm install my-first-tool
npx my-first-tool --help
```

## Common Pitfalls

**1. Forgetting `private: true` on the root.** Without it, `npm publish --workspaces` will try to publish the root package too. This either fails or publishes garbage.

**2. Circular workspace dependencies.** If tool A depends on tool B and tool B depends on tool A, npm will silently create a broken symlink loop. Architect your shared code as separate utility packages instead.

**3. Lock file conflicts.** With 50+ packages and multiple contributors, `package-lock.json` becomes a merge conflict magnet. Use `npm install --prefer-offline` in CI to avoid unnecessary lock file changes, and consider a `.gitattributes` entry to auto-resolve lock file conflicts.

**4. Inconsistent versions.** When 30 packages depend on `axios`, keeping them on the same version matters. Use `npm ls axios` to audit, or add a tool like `syncpack` to enforce version consistency.

**5. Slow installs.** A workspace with 50+ packages and hundreds of dependencies can take minutes to install. Use `npm ci` in CI (it skips the resolution step and installs from the lock file directly), and consider `--ignore-scripts` if postinstall hooks aren't needed.

## Comparison with pnpm and Yarn Workspaces

All three package managers support workspaces, but they differ in meaningful ways:

**pnpm workspaces** use a content-addressable store and strict isolation. Dependencies are hard-linked from a global store, so disk usage is minimal even across hundreds of packages. pnpm does not hoist by default, which eliminates phantom dependency bugs but requires every package to explicitly declare its dependencies. For large CLI collections, pnpm's speed and strictness make it the strongest choice if you're starting fresh.

**Yarn workspaces** (both Classic and Berry/v4) offer similar hoisting behavior to npm but add features like `yarn workspaces foreach` for parallel script execution and built-in change detection via `yarn workspaces since`. Yarn Berry's Plug'n'Play mode eliminates `node_modules` entirely, which can be faster but requires ecosystem compatibility.

**npm workspaces** are the simplest option — no extra tooling, no configuration beyond the `workspaces` field. For teams already using npm, there's zero migration cost. The tradeoff is fewer features: no built-in parallel execution, no change detection, and hoisting-related phantom dependency risks.

For a CLI tool collection specifically, the choice usually comes down to: npm if you want simplicity, pnpm if you want strictness and speed. Yarn lands somewhere in between but adds complexity that rarely pays off for CLI-only monorepos.

## Wrapping Up

npm workspaces turn the pain of managing a large CLI tool collection into a streamlined workflow. One repo, one install, one CI pipeline — with each tool still independently versioned and published. The key is understanding hoisting behavior, guarding against phantom dependencies, and keeping your workspace scripts lean with `--if-present`.

Start with a flat `packages/*` structure, add tools as you build them, and let npm handle the dependency graph. When your collection outgrows npm's capabilities, pnpm is a natural next step that preserves the same workspace model with stricter guarantees.

The monorepo approach scales. Whether you have 5 tools or 50, the workflow stays the same — and that consistency is what makes workspaces worth adopting.
