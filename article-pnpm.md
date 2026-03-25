# pnpm: Why It's Faster and How to Switch from npm

Package management in JavaScript has always been a source of friction. Duplicate dependencies, bloated `node_modules` folders, and slow install times plague projects as they scale. pnpm solves these problems with a fundamentally different approach to how packages are stored and linked on disk. If you've been using npm and wondering whether pnpm is worth the switch, this guide breaks down exactly why it's faster, how it works under the hood, and how to migrate without breaking your project.

## The Problem with npm's Flat node_modules

npm installs dependencies using a flat `node_modules` structure. Every package—and every version of every package—gets its own copy inside `node_modules`. If ten projects on your machine use `lodash@4.17.21`, you have ten identical copies sitting on disk.

This approach has two major costs:

1. **Disk space** — Large monorepos can easily consume tens of gigabytes in duplicated packages.
2. **Install speed** — Every `npm install` copies files from the cache into the project, which is I/O-bound and slow on spinning disks or CI runners with limited SSD throughput.

There's also a subtler problem: the flat structure allows your code to import packages you never declared as dependencies. This is called **phantom dependencies**, and it causes builds that work locally to fail in production when a transitive dependency gets removed.

## How pnpm's Content-Addressable Store Works

pnpm takes a completely different approach. Instead of copying packages into each project, it maintains a single **content-addressable store** on your machine, typically located at `~/.local/share/pnpm/store`.

Here's what "content-addressable" means in practice:

- Every file from every package is stored exactly once, indexed by its content hash.
- When you run `pnpm install`, pnpm creates **hard links** from the store to your project's `node_modules`. A hard link is a filesystem-level pointer to the same data on disk—no bytes are copied.
- If two projects use the same version of `react`, they both point to the same physical files. Zero duplication.

The result is dramatic. On a machine with 20 JavaScript projects, pnpm's store might use 2 GB where npm would consume 15 GB. Installs are faster because creating a hard link is nearly instant compared to copying megabytes of files.

## Strict node_modules: No More Phantom Dependencies

pnpm doesn't use a flat `node_modules` layout. Instead, it creates a **nested, symlinked structure** that strictly enforces your declared dependencies.

```
node_modules/
  .pnpm/
    react@18.3.1/
      node_modules/
        react/          # actual files (hard-linked from store)
        loose-envify/   # symlink to .pnpm/loose-envify@1.4.0/...
    loose-envify@1.4.0/
      node_modules/
        loose-envify/
  react -> .pnpm/react@18.3.1/node_modules/react   # symlink
```

Your code can only import packages listed in your `package.json`. If you accidentally rely on a transitive dependency, pnpm will throw a `MODULE_NOT_FOUND` error immediately—catching the bug before it reaches production.

This strictness is a feature, not a limitation. It forces clean dependency declarations and makes builds reproducible across environments.

## Workspace Protocol and Monorepo Support

pnpm has first-class monorepo support through its **workspace protocol**. Define a `pnpm-workspace.yaml` at the root:

```yaml
packages:
  - "packages/*"
  - "apps/*"
```

Then reference local packages using the `workspace:` protocol in `package.json`:

```json
{
  "dependencies": {
    "@myorg/shared-utils": "workspace:^",
    "@myorg/ui-components": "workspace:*"
  }
}
```

The `workspace:^` syntax resolves to the local package during development and gets replaced with the actual version range when you publish. This means you never have to manually sync version numbers across packages.

## Filtering: Run Commands Across Specific Packages

In a monorepo, you rarely want to run a command in every package. pnpm's `--filter` flag lets you target exactly what you need:

```bash
# Build only the shared-utils package
pnpm --filter @myorg/shared-utils build

# Test everything that depends on shared-utils
pnpm --filter ...@myorg/shared-utils test

# Run lint in all packages under apps/
pnpm --filter "./apps/**" lint

# Run build in packages changed since main
pnpm --filter "...[origin/main]" build
```

The `...` prefix means "this package and all its dependents." The `[origin/main]` syntax filters to packages with changes since a git ref. Combined, these make CI pipelines significantly faster by skipping unchanged packages.

## npm vs. pnpm: Comparison Table

| Feature | npm | pnpm |
|---|---|---|
| **Storage** | Flat copies per project | Content-addressable store with hard links |
| **Disk usage** | High (duplicated across projects) | Low (single copy per unique file) |
| **Install speed** | Moderate | 2-3x faster on average |
| **node_modules structure** | Flat (hoisted) | Strict (symlinked) |
| **Phantom dependencies** | Allowed silently | Blocked by default |
| **Monorepo support** | Via npm workspaces (basic) | Workspace protocol + filtering (advanced) |
| **Lockfile** | `package-lock.json` | `pnpm-lock.yaml` |
| **Peer dependency handling** | Auto-installed (v7+) | Strict, warns on missing |
| **Side effects cache** | No | Yes (caches postinstall scripts) |
| **Patching** | Requires `patch-package` | Built-in `pnpm patch` command |

## Migration Steps: Switching from npm to pnpm

### Step 1: Install pnpm

```bash
# Using corepack (built into Node.js 16.13+)
corepack enable
corepack prepare pnpm@latest --activate

# Or standalone install
curl -fsSL https://get.pnpm.io/install.sh | sh -
```

### Step 2: Remove npm Artifacts

```bash
rm -rf node_modules package-lock.json
```

If you're in a monorepo, remove `node_modules` from all packages:

```bash
find . -name "node_modules" -type d -prune -exec rm -rf {} +
```

### Step 3: Generate the pnpm Lockfile

```bash
pnpm install
```

pnpm reads your existing `package.json` files and generates `pnpm-lock.yaml`. Review it into version control.

### Step 4: Fix Phantom Dependencies

This is the most likely source of breakage. If your code imports a package not listed in `package.json`, pnpm will refuse to resolve it. Fix each case by adding the missing dependency explicitly:

```bash
pnpm add <missing-package>
```

### Step 5: Update CI and Scripts

Replace `npm` commands in your CI config and scripts:

| npm | pnpm |
|---|---|
| `npm install` | `pnpm install` |
| `npm run build` | `pnpm build` |
| `npm test` | `pnpm test` |
| `npx create-react-app` | `pnpm dlx create-react-app` |
| `npm publish` | `pnpm publish` |

### Step 6: Set the packageManager Field

Add this to your root `package.json` to enforce pnpm across your team:

```json
{
  "packageManager": "pnpm@9.15.4"
}
```

With corepack enabled, anyone who tries to use npm in this project will get a warning.

### Step 7: Create pnpm-workspace.yaml (Monorepos Only)

If migrating a monorepo, create the workspace config file and remove the `workspaces` field from `package.json`, since pnpm uses its own configuration.

## When to Stay with npm

pnpm isn't always the right choice. If your project is small, has few dependencies, and doesn't share a machine with other JavaScript projects, the disk savings are negligible. Some deployment platforms also don't support pnpm out of the box, though this is increasingly rare as Vercel, Netlify, and Railway all support it natively.

For everything else—monorepos, CI-heavy workflows, machines with many projects, or teams tired of phantom dependency bugs—pnpm is a strict upgrade. The migration is straightforward, the tooling is mature, and the performance difference is immediately noticeable.
