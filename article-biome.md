# Biome: The Rust-Powered Linter/Formatter Replacing ESLint + Prettier

If you've ever waited for ESLint to crawl through a large codebase, or spent an afternoon wrestling with conflicting Prettier and ESLint rules, you already know the pain. Biome is a single Rust-powered tool that replaces both ESLint and Prettier — and it does it at speeds that make your old setup feel like dial-up internet.

## What Is Biome?

Biome is an all-in-one toolchain for JavaScript, TypeScript, JSX, TSX, JSON, and CSS. It provides linting, formatting, and import sorting in a single binary with zero dependencies. Originally forked from the now-abandoned Rome project, Biome has rapidly matured into a production-ready tool backed by an active open-source community.

The core value proposition is simple: instead of installing ESLint, Prettier, eslint-config-prettier, eslint-plugin-import, and a dozen other packages, you install one tool. That tool is written in Rust, so it processes files in parallel across CPU cores and finishes before you can blink.

## Speed: How Fast Are We Talking?

Biome's performance numbers are not incremental improvements — they are order-of-magnitude jumps. On a typical medium-sized project (around 2,000 files), Biome formats the entire codebase in under 500 milliseconds. The same job takes Prettier roughly 12 seconds. That is a 25x speedup.

Linting tells a similar story. Biome can lint 2,000 files in about 300 milliseconds. ESLint, depending on your plugin configuration, often takes 15 to 30 seconds for the same workload. On CI pipelines, where every second costs money and developer patience, this difference is transformative.

The secret is Rust's zero-cost abstractions and Biome's custom parser, which was written from scratch to maximize throughput. Unlike ESLint, which spins up a Node.js runtime and evaluates JavaScript-based rules, Biome's rules are compiled native code. There is no interpreter overhead, no garbage collection pauses, and no cold-start penalty.

## Migrating from ESLint

Biome ships with a built-in migration command that reads your existing ESLint configuration and generates an equivalent `biome.json` file:

```bash
npx @biomejs/biome migrate eslint --write
```

This command inspects your `.eslintrc`, `eslint.config.js`, or `eslint.config.mjs` and maps supported rules to their Biome equivalents. It also migrates Prettier settings if it detects them. After running the command, review the generated `biome.json` to confirm the mappings look correct.

Not every ESLint rule has a Biome counterpart. Biome currently implements over 300 lint rules, covering the most commonly used rules from `eslint`, `typescript-eslint`, `eslint-plugin-react`, `eslint-plugin-react-hooks`, `eslint-plugin-jsx-a11y`, `eslint-plugin-import`, and `eslint-plugin-unicorn`. If your project relies on a niche custom plugin, you may need to keep ESLint around for those specific rules while using Biome for everything else.

A practical migration path for large teams is to run both tools in parallel for a sprint or two. Configure Biome as the formatter and primary linter, then keep ESLint active only for rules Biome does not yet cover. Once you confirm parity, remove ESLint entirely.

## Configuration

Biome uses a single `biome.json` (or `biome.jsonc`) file at the root of your project. Here is a realistic configuration:

```json
{
  "$schema": "https://biomejs.dev/schemas/1.9.0/schema.json",
  "organizeImports": {
    "enabled": true
  },
  "formatter": {
    "enabled": true,
    "indentStyle": "space",
    "indentWidth": 2,
    "lineWidth": 100
  },
  "linter": {
    "enabled": true,
    "rules": {
      "recommended": true,
      "complexity": {
        "noExcessiveCognitiveComplexity": "warn"
      },
      "suspicious": {
        "noExplicitAny": "error"
      },
      "style": {
        "noNonNullAssertion": "warn"
      }
    }
  },
  "files": {
    "ignore": ["dist", "node_modules", ".next"]
  }
}
```

Rules are organized into categories — `complexity`, `correctness`, `performance`, `security`, `style`, and `suspicious` — which makes it easy to tune specific areas without hunting through a flat list of hundreds of rule names. Enabling `"recommended": true` activates a sensible default set, and you override individual rules as needed.

Biome also supports per-directory overrides. If your test files need different rules than your source code, you can scope configurations by file path patterns directly inside `biome.json`, eliminating the need for multiple config files.

## IDE Integration

Biome has first-class extensions for VS Code and editors that support the Language Server Protocol (LSP), including Neovim, Helix, and Zed.

The VS Code extension provides real-time lint diagnostics, format-on-save, code actions (quick fixes), and import sorting. Install it from the marketplace by searching for "Biome." Then add this to your workspace settings:

```json
{
  "editor.defaultFormatter": "biomejs.biome",
  "editor.formatOnSave": true,
  "editor.codeActionsOnSave": {
    "quickfix.biome": "explicit",
    "source.organizeImports.biome": "explicit"
  }
}
```

Because Biome's LSP server is a native binary, diagnostics appear instantly as you type. There is no perceptible delay, even in files with thousands of lines. If you have ever watched ESLint's squiggly lines lag behind your cursor, you will appreciate the difference immediately.

For Neovim users, configure Biome through `nvim-lspconfig` by pointing the `biome` server to the binary in your project's `node_modules/.bin/biome`. The setup is minimal and the experience is equally fast.

## CLI Usage

Biome's CLI is refreshingly straightforward:

```bash
# Format files
npx @biomejs/biome format --write ./src

# Lint files
npx @biomejs/biome lint --write ./src

# Do everything at once: format, lint, and organize imports
npx @biomejs/biome check --write ./src

# Run in CI (no writes, exit code 1 on errors)
npx @biomejs/biome ci ./src
```

The `check` command is the one you will use most. It runs the formatter, linter, and import organizer in a single pass, applying safe fixes automatically when you pass `--write`. The `ci` command is designed for pipelines — it reports all diagnostics and exits with a non-zero code if anything fails, without modifying files.

For monorepos, Biome discovers `biome.json` files in subdirectories and applies the closest configuration to each file, similar to how `.eslintrc` cascading works. You can also pass `--config-path` to point at a specific configuration.

Add Biome to your CI pipeline by replacing your existing lint and format steps:

```yaml
- name: Check code quality
  run: npx @biomejs/biome ci ./src
```

One command. One dependency. Sub-second execution.

## When Should You Switch?

Switch now if you are starting a new project. There is no reason to set up ESLint and Prettier from scratch when Biome gives you both in a single install with better performance and less configuration.

Switch soon if your team spends noticeable time waiting for linting in CI, if you regularly fight ESLint-Prettier conflicts, or if your `devDependencies` list has more than five linting-related packages. The migration path is well-documented and the tooling supports a gradual transition.

Wait if your project depends heavily on custom ESLint plugins with no Biome equivalents — think domain-specific rules for GraphQL schemas, Relay, or internal company plugins. In that case, monitor Biome's plugin API roadmap. The team is actively working on extensibility, and community-contributed rules are landing at a steady pace.

For the vast majority of JavaScript and TypeScript projects, Biome is ready today. It is faster, simpler, and eliminates an entire category of tooling headaches. Install it, migrate your config, and reclaim those wasted seconds — they add up to hours over the life of a project.
