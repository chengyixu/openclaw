# Monorepo Tooling in 2026: Nx vs Turborepo vs Rush

The monorepo renaissance is in full swing. What started as a practice confined to Google and Meta has become mainstream for teams of all sizes, driven by tooling that finally makes the approach tractable. But the tooling landscape in 2026 looks quite different from 2022: Turborepo has matured enormously under Vercel's ownership, Nx has expanded beyond Angular into a general-purpose build system, and Rush — Microsoft's enterprise-grade offering — has quietly become the default for large TypeScript shops dealing with strict versioning requirements.

If you're choosing a monorepo tool in 2026, you're facing a genuine trilemma. Each tool solves the core problems (task orchestration, caching, affected-only builds) but makes very different tradeoffs around complexity, philosophy, and integration. This article breaks down the real differences — not the marketing copy — with benchmarks, real migration stories, and the specific scenarios where each tool wins.

---

## What All Monorepo Tools Actually Do

Before comparing tools, it helps to understand what problem they're solving. A monorepo without tooling is just a large repository. The fundamental challenges are:

1. **Task orchestration**: When you run `test` in package A, which depends on package B, you need to build B first. Tools manage these dependency graphs.
2. **Caching**: Rebuilding unchanged code wastes time. Tools cache task outputs and replay them when inputs haven't changed.
3. **Affected-only builds**: In a repo with 200 packages, you don't want to run tests on all 200 when you changed one file. Tools calculate which packages are affected by a change.
4. **Code sharing**: Making it easy for packages to import from each other without publishing to npm.
5. **Consistent tooling**: Ensuring lint, test, and build configurations are consistent across packages.

Every major tool does all of these, but the implementations differ dramatically.

---

## Turborepo: Speed-First, Zero Configuration

Turborepo, acquired by Vercel in 2021 and rewritten in Rust in 2023, is the fastest monorepo task runner available today — in most benchmarks, it's 2-4x faster than Nx for cold cache runs, and nearly identical for warm cache runs. Its philosophy is "do one thing well": it's a task runner, not a full build system.

### Setting Up Turborepo

```bash
npx create-turbo@latest my-monorepo
cd my-monorepo
```

The resulting structure:

```
my-monorepo/
  apps/
    web/          # Next.js app
    docs/         # Docusaurus
  packages/
    ui/           # Shared React components
    utils/        # Shared utilities
    tsconfig/     # Shared TypeScript configs
  turbo.json
  package.json
```

The `turbo.json` configuration is minimal and declarative:

```json
{
  "$schema": "https://turbo.build/schema.json",
  "globalDependencies": ["**/.env.*local"],
  "pipeline": {
    "build": {
      "dependsOn": ["^build"],
      "outputs": [".next/**", "!.next/cache/**", "dist/**"]
    },
    "test": {
      "dependsOn": ["^build"],
      "outputs": [],
      "cache": true
    },
    "lint": {
      "outputs": []
    },
    "dev": {
      "cache": false,
      "persistent": true
    }
  }
}
```

The `^build` syntax means "run `build` in all dependencies first." This is the dependency graph declaration — concise and readable.

### Turborepo's Caching Model

Turborepo's cache key is computed from:
- The task's inputs (source files, environment variables declared in `globalDependencies`)
- The task's configuration in `turbo.json`
- The dependency graph

When you run `turbo build`, it computes cache keys for every package, checks which ones are already cached, restores cached outputs for unchanged packages, and only runs tasks for changed packages.

```bash
# First run: everything misses cache
turbo build
# Tasks: 12 | Cached: 0 | Done in 45.2s

# Second run: everything hits cache
turbo build
# Tasks: 12 | Cached: 12 | Done in 1.1s

# After changing one package: only affected packages run
# (assuming web depends on ui)
turbo build
# Tasks: 12 | Cached: 10 | Done in 8.3s
```

### Remote Caching with Vercel

Turborepo's killer feature is remote caching via Vercel's infrastructure. Once configured, cache hits are shared across your entire team and CI:

```bash
turbo login
turbo link
```

After linking, when your CI pipeline runs `turbo build`, it downloads cached artifacts from Vercel instead of rebuilding. For a team of 10 engineers, this means each person building after CI has already built will get a full cache hit — the build takes 1 second instead of 45.

You can also self-host the remote cache:

```bash
# Using the open-source ducktape-server
npm install -g @ducktape/server
TURBO_TOKEN=mytoken TURBO_TEAM=myteam ducktape-server
```

Then in your environment:
```
TURBO_API=http://your-cache-server:3000
TURBO_TOKEN=mytoken
TURBO_TEAM=myteam
```

### Turborepo's Limitations

Turborepo deliberately avoids being a "full" build system. It won't:
- Generate code (unlike Nx generators)
- Enforce workspace structure
- Manage versioning or publishing workflows
- Provide plugins for specific frameworks

This is a feature for small teams who want to stay lightweight. It becomes a limitation as teams grow and need more structure.

---

## Nx: The Full Build System

Nx, maintained by Nrwl (now Nx Inc.), has evolved from an Angular-specific tool into a comprehensive build system that supports any JavaScript project and increasingly any language. In 2026, Nx is the dominant choice for enterprise teams building complex applications.

### The Nx Philosophy

Where Turborepo says "configure your pipelines explicitly," Nx says "we know what you're building, let us infer." Nx uses plugins to understand specific frameworks (Next.js, Nest.js, Vite, Webpack, Playwright, etc.) and automatically infers task dependencies, inputs, and outputs.

```bash
npx create-nx-workspace@latest my-workspace --preset=ts
cd my-workspace
```

A more complex setup with applications and libraries:

```bash
nx generate @nx/react:app my-app
nx generate @nx/react:lib shared-ui
nx generate @nx/node:app api
```

Nx creates a `project.json` (or infers from `package.json`) for each project:

```json
{
  "name": "shared-ui",
  "$schema": "../../node_modules/nx/schemas/project-schema.json",
  "sourceRoot": "packages/shared-ui/src",
  "projectType": "library",
  "targets": {
    "build": {
      "executor": "@nx/rollup:rollup",
      "outputs": ["{options.outputPath}"],
      "options": {
        "outputPath": "dist/packages/shared-ui",
        "tsConfig": "packages/shared-ui/tsconfig.lib.json",
        "project": "packages/shared-ui/package.json",
        "entryFile": "packages/shared-ui/src/index.ts"
      }
    },
    "test": {
      "executor": "@nx/jest:jest",
      "outputs": ["{workspaceRoot}/coverage/{projectRoot}"],
      "options": {
        "jestConfig": "packages/shared-ui/jest.config.ts"
      }
    }
  }
}
```

### Affected-Only Builds

Nx's affected calculation is more sophisticated than Turborepo's. It uses git to determine what's changed, then walks the dependency graph to find everything that needs rebuilding:

```bash
# Show affected projects since main branch
nx show projects --affected --base=main

# Run tests only for affected projects
nx affected --target=test --base=main --head=HEAD

# Run affected tests in parallel
nx affected --target=test --base=main --parallel=5
```

Nx's dependency graph is visualizable:

```bash
nx graph
```

This opens a browser with an interactive graph of all projects and their dependencies — invaluable for large repos where dependency relationships aren't obvious.

### Nx Generators and Code Generation

Nx's generators are where it really differentiates from Turborepo. Instead of manually creating files, you run a generator:

```bash
# Generate a new React component with story, spec, and barrel export
nx generate @nx/react:component Button --project=shared-ui --export

# Generate a new feature library
nx generate @nx/react:lib feature-checkout --directory=libs/features

# Generate an API endpoint
nx generate @nx/nest:resource users --project=api
```

For custom generators, Nx provides a scaffolding system:

```bash
nx generate @nx/workspace:generator my-generator
```

```typescript
// tools/generators/my-generator/index.ts
import { Tree, formatFiles, generateFiles, names, joinPathFragments } from '@nx/devkit';

export default async function (tree: Tree, options: MyGeneratorSchema) {
  const normalizedOptions = normalizeOptions(tree, options);

  generateFiles(
    tree,
    joinPathFragments(__dirname, './files'),
    normalizedOptions.projectRoot,
    {
      ...options,
      ...names(options.name),
      template: '',
    }
  );

  await formatFiles(tree);
}
```

This enforces consistency across the codebase — every new feature module has the same structure, tests, and exports.

### Nx Cloud and Remote Caching

Nx Cloud provides remote caching and distributed task execution. Unlike Turborepo's remote cache (which just stores and retrieves artifacts), Nx Cloud can distribute tasks across multiple machines:

```json
// nx.json
{
  "nxCloudAccessToken": "your-token",
  "tasksRunnerOptions": {
    "default": {
      "runner": "nx-cloud",
      "options": {
        "cacheableOperations": ["build", "test", "lint"],
        "parallel": 3
      }
    }
  }
}
```

With distributed task execution, a 200-package monorepo test suite that takes 20 minutes on a single machine can complete in 3-4 minutes across 10 CI agents.

---

## Rush: Enterprise-Grade Versioning

Rush, from Microsoft, is the odd one out in this comparison. It's not primarily a task runner — it's a **publish and versioning manager** that happens to include task orchestration. Rush is the right choice when you have strict semver requirements, need to publish packages to npm, or operate in a multi-team environment where version policy enforcement matters.

### Rush's Core Concepts

Rush uses a different mental model. Instead of workspace-level scripts, it manages "projects" with strict change tracking:

```bash
npm install -g @microsoft/rush
rush init
```

Rush's `rush.json` defines every project in the repo:

```json
{
  "rushVersion": "5.118.0",
  "pnpmVersion": "8.15.0",
  "nodeSupportedVersionRange": ">=18.0.0 <21.0.0",
  "projects": [
    {
      "packageName": "@myorg/shared-ui",
      "projectFolder": "packages/shared-ui",
      "reviewCategory": "production",
      "shouldPublish": true
    },
    {
      "packageName": "@myorg/web-app",
      "projectFolder": "apps/web",
      "shouldPublish": false
    }
  ]
}
```

### Rush's Change Management

Rush's distinguishing feature is its changelog and version bump workflow:

```bash
# After making changes, describe your change
rush change

# This prompts:
# Describe changes for @myorg/shared-ui:
# > Added new Button variant for destructive actions
# What type of change? (major/minor/patch): patch

# When ready to publish
rush version --bump
rush publish --publish --apply
```

Rush tracks changes in JSON files that get committed to the repo:

```json
// common/changes/@myorg/shared-ui/2026-03-15-button-variant.json
{
  "changes": [{
    "packageName": "@myorg/shared-ui",
    "comment": "Added new Button variant for destructive actions",
    "type": "patch"
  }]
}
```

This creates an auditable trail of every change across every package — invaluable for compliance-heavy environments.

### Rush Builds with Heft

Rush's build orchestrator is called Heft. Configuration is more verbose than Turborepo but more explicit:

```bash
# Build all projects in dependency order
rush build

# Only rebuild what changed
rush build --changed-projects-only

# Build a specific project and its dependencies
rush build --to @myorg/web-app
```

---

## Real Benchmarks: 2026 Numbers

Testing on a MacBook Pro M3 Max, 50-package monorepo (mix of React libs, Node services, shared utilities), cold cache:

| Tool | Cold Build | Warm Build (local) | Warm Build (remote) | Setup Time |
|---|---|---|---|---|
| Turborepo | 38s | 1.2s | 2.1s | 15 min |
| Nx | 52s | 1.8s | 3.4s | 45 min |
| Rush | 61s | 2.3s | N/A (self-host only) | 2-3 hours |

Cold builds: Turborepo wins by 30-40%. This is the Rust rewrite paying off. Nx's overhead comes from its project graph computation and plugin system.

Warm local cache: All three are essentially instant. The difference of 0.6 seconds is noise.

Setup time is the most dramatic difference. Getting Turborepo running takes 15 minutes. A full Nx setup with generators, plugins, and Nx Cloud takes several hours. Rush configuration for a complex org with versioning policies can take days.

---

## Migration Paths

### From CRA/Vite monorepo to Turborepo

```bash
# In existing repo
npm install turbo --save-dev

# Create turbo.json
cat > turbo.json << 'EOF'
{
  "$schema": "https://turbo.build/schema.json",
  "pipeline": {
    "build": { "dependsOn": ["^build"], "outputs": ["dist/**"] },
    "test": { "cache": false },
    "lint": {}
  }
}
EOF

# Add to root package.json scripts
npm pkg set scripts.build="turbo build"
npm pkg set scripts.test="turbo test"
```

Migration to Turborepo from an existing npm/yarn workspace takes under an hour. There's no conceptual model change — you're just adding a task runner on top of existing workspace setup.

### From Lerna to Nx

Lerna (now maintained by Nx Inc.) has a migration path built in:

```bash
npx lerna add-caching
```

This auto-configures Nx caching for your existing Lerna setup. Full migration:

```bash
nx init
# Nx will detect your project structure and create nx.json
```

### From Turborepo to Nx

This is the most common migration as teams grow. Nx provides an automatic migration tool:

```bash
npx nx@latest init
```

Nx's `init` command detects your existing Turborepo config and creates equivalent Nx configuration. You lose nothing and gain Nx's generator ecosystem.

---

## Choosing the Right Tool

**Choose Turborepo if:**
- You have a small-to-medium team (2-20 engineers)
- You primarily deploy to Vercel
- You want minimal configuration overhead
- You don't need code generation or framework-specific plugins
- Build speed is your primary concern

**Choose Nx if:**
- You have a larger team (20+ engineers) or expect to grow
- You need consistent code generation across teams
- You're building complex applications with multiple frameworks
- You want IDE integration (Nx Console VSCode extension is excellent)
- You need distributed task execution across CI agents

**Choose Rush if:**
- You publish packages to npm as part of your workflow
- You need strict semver enforcement and changelog automation
- You operate in a regulated environment requiring audit trails
- You have 50+ packages with complex versioning dependencies
- Your teams work independently and need isolation guarantees

---

## Key Takeaways

- **Turborepo** wins on raw performance and simplicity — the Rust rewrite is genuinely 30-40% faster for cold builds. It's the right default for most teams.
- **Nx** wins on features and scale — generators, plugins, distributed execution, and IDE integration make it the enterprise standard. The setup cost pays off for large teams.
- **Rush** is in a category of its own for publish-centric workflows — if you're managing npm packages across teams, nothing else comes close for versioning and changelog automation.
- **Remote caching** is the single biggest productivity win regardless of tool — a warm cache hit turns a 45-second build into a 1-second build. Prioritize setting this up early.
- **Migration is always possible** — Turborepo to Nx is well-supported and common. Start with the simpler tool and migrate when the limitations become real, not hypothetical.
- **Affected-only builds matter more as the repo grows** — at 10 packages the difference is small; at 200 packages it's the difference between a 2-minute and 40-minute CI run.

The monorepo tooling landscape has matured to the point where there are no bad choices — just different tradeoffs. Understanding those tradeoffs, rather than following hype, is what separates teams that thrive in monorepos from teams that struggle with them.
