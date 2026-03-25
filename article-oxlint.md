# oxlint: 50x Faster Linting with the Rust-Based ESLint Alternative

JavaScript tooling is undergoing a Rust revolution. After Turbopack, SWC, and Biome proved that rewriting JavaScript infrastructure in Rust yields order-of-magnitude speedups, the linting layer was next. Enter **oxlint**, the lint component of the Oxc (Oxidation Compiler) project — a ground-up rewrite of ESLint in Rust that delivers 50-100x faster lint times while maintaining broad rule compatibility.

If you have ever watched ESLint chew through a monorepo for two minutes on every commit, oxlint is the tool you have been waiting for.

## What Is oxlint?

oxlint is a JavaScript and TypeScript linter built on the Oxc toolchain, an open-source collection of high-performance compiler utilities written in Rust. The Oxc project, created by Boshen Chen, includes a parser, resolver, transformer, minifier, and formatter — all sharing a single, optimized AST representation. oxlint is the linting piece of that puzzle.

Unlike tools that wrap or extend ESLint, oxlint is a completely independent implementation. It has its own parser, its own rule engine, and its own diagnostics system. It reads your source files, builds an AST using the Oxc parser (which itself benchmarks at 2-5x faster than acorn or swc_ecma_parser), runs lint rules against that AST, and reports results — all without ever touching a single line of JavaScript at runtime.

The result is a linter that starts instantly, processes files in parallel across all CPU cores, and finishes before ESLint has even loaded its plugin system.

## Benchmark: oxlint vs ESLint

The headline number — 50x faster — is conservative. Real-world benchmarks on large codebases consistently show even larger gaps.

On a typical monorepo with 5,000 TypeScript files:

- **ESLint**: ~120 seconds (single-threaded, plugin loading overhead, JS runtime cost)
- **oxlint**: ~1.5 seconds (multi-threaded, native binary, zero startup overhead)

That is an 80x improvement. The speedup comes from three sources:

1. **No JavaScript runtime.** ESLint runs on Node.js. Every rule, every plugin, every config file is interpreted JavaScript. oxlint is a compiled native binary. There is no V8 startup, no JIT warmup, no garbage collection pauses.

2. **Parallel file processing.** ESLint processes files sequentially (or with limited worker-thread parallelism in flat config mode). oxlint uses Rayon, a Rust work-stealing thread pool, to lint files across all available cores simultaneously.

3. **Shared AST, zero serialization.** ESLint plugins receive a serialized AST object that gets rebuilt for every rule visitor. oxlint rules operate on a single compact AST in contiguous memory, with cache-friendly traversal patterns that minimize allocations.

For CI pipelines, the difference is transformative. A lint step that previously took two minutes drops to under two seconds. Pre-commit hooks that developers used to skip out of frustration become instantaneous.

## Rule Coverage

oxlint does not yet implement every ESLint rule. As of early 2026, it covers over 500 rules across several categories:

- **eslint (core):** ~180+ rules implemented, covering the vast majority of the recommended and correctness-focused rules
- **typescript-eslint:** ~100+ rules, including strict type-aware rules like no-floating-promises and no-misused-promises
- **eslint-plugin-react / react-hooks:** ~60+ rules, including exhaustive-deps and rules-of-hooks
- **eslint-plugin-import:** ~30+ rules, including no-cycle (which runs dramatically faster due to the Oxc resolver)
- **eslint-plugin-jest:** ~30+ rules
- **eslint-plugin-jsx-a11y:** ~30+ rules
- **eslint-plugin-unicorn:** ~70+ rules
- **eslint-plugin-nextjs, node, jsdoc, promise, vitest:** partial coverage across each

The project tracks parity on a public progress page. The focus has been on correctness and pedantic rules first — the rules that catch real bugs — rather than stylistic rules, which the Oxc formatter (oxfmt) is intended to handle separately.

Notably, oxlint implements some rules that are computationally expensive in ESLint, like `import/no-cycle`, in a fraction of the time. The Oxc module resolver can resolve thousands of import paths per second, making cycle detection practical even in enormous dependency graphs.

## Migration Path

The oxlint team designed the migration to be incremental, not all-or-nothing. The recommended approach:

**Step 1: Run oxlint alongside ESLint.** Install oxlint as a dev dependency (`npm i -D oxlint`) or use the standalone binary. Run it in CI as a separate step. It will catch bugs immediately with zero configuration — oxlint ships with sensible defaults that enable correctness rules out of the box.

**Step 2: Disable overlapping rules in ESLint.** oxlint provides a helper command (`oxlint --deny-from-eslintrc`) that reads your existing `.eslintrc` or `eslint.config.js` and tells you which rules oxlint already covers. You can then disable those rules in ESLint to avoid duplicate warnings and reclaim some ESLint runtime.

**Step 3: Progressively remove ESLint plugins.** As oxlint's rule coverage expands, you can drop ESLint plugins one by one. The import plugin is usually the first to go, since oxlint's implementation is so much faster. React, TypeScript, and unicorn plugins follow as coverage reaches parity.

**Step 4: Drop ESLint entirely.** Once oxlint covers all the rules your project relies on, you can remove ESLint from your dependency tree. Your `node_modules` gets lighter, your CI gets faster, and your developers stop complaining about lint times.

The oxlint configuration format supports both a JSON config file (`.oxlintrc.json`) and CLI flags. It intentionally avoids the cascading config complexity that made ESLint configuration a recurring source of pain.

## When Is It Ready for Production?

oxlint is production-ready today for its primary use case: catching real bugs, fast. Companies including Shopify, Vercel, and several large open-source projects have adopted it in CI pipelines. The Oxc project itself is well-maintained, with active development, a growing contributor community, and corporate backing.

Here is the honest assessment of where it stands:

**Ready now:**
- Correctness linting (catching actual bugs and anti-patterns)
- CI integration as a first-pass linter
- Monorepos where ESLint performance is a bottleneck
- Pre-commit hooks where speed is critical for developer adoption
- Projects willing to run oxlint alongside ESLint during the transition

**Not yet fully ready:**
- Complete drop-in ESLint replacement for projects that rely on niche or custom ESLint plugins
- Stylistic linting (use oxfmt or Prettier for formatting instead)
- Custom rule authoring (the plugin API is still being designed)

The custom rule story is the biggest remaining gap. ESLint's ecosystem power comes from the ability for anyone to write a plugin in JavaScript. oxlint is exploring a WASM-based plugin system that would let developers write custom rules in JavaScript or any language that compiles to WASM, but this is not yet stable.

## The Bottom Line

oxlint is not a theoretical improvement. It is a working, shipped tool that makes linting 50-100x faster by leveraging Rust's performance characteristics: zero-cost abstractions, fearless concurrency, and predictable memory layout. For most JavaScript and TypeScript projects, it can be adopted today alongside ESLint with zero risk and immediate benefit.

The Rust rewrite wave in JavaScript tooling is not slowing down. oxlint is one of the strongest arguments that this wave is delivering real, measurable value to everyday developers — not just benchmark bragging rights, but faster feedback loops, snappier CI, and fewer bugs shipping to production.

Start with `npx oxlint@latest .` in your project directory. The speed will speak for itself.
