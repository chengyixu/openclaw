# tsx: Run TypeScript CLI Tools Without Compiling

TypeScript has become the default language for serious JavaScript development, but the compilation step remains a constant source of friction. Every time you want to run a `.ts` file, you face the same ritual: configure `tsconfig.json`, compile to JavaScript, then execute the output. For CLI tools and scripts, this workflow is absurd. You want to run code, not manage a build pipeline.

tsx eliminates that entire ceremony. It lets you execute TypeScript files directly, with zero configuration, as if TypeScript were a scripting language. No `tsconfig.json` required. No `dist` folder. No build step. Just `tsx your-script.ts` and you are running.

## What tsx Actually Does

tsx is a Node.js enhancement that transparently compiles TypeScript to JavaScript at runtime using esbuild under the hood. When you run `tsx script.ts`, it intercepts Node's module resolution, transforms your TypeScript on the fly, and feeds the resulting JavaScript to the V8 engine. The transformation happens in memory — no files are written to disk, no artifacts are left behind.

This is not interpretation. Your TypeScript is still compiled to JavaScript before execution. The difference is that tsx handles it invisibly, in milliseconds, without requiring any configuration from you. esbuild's speed makes this practical — transforming even large files takes single-digit milliseconds, so the overhead is negligible for CLI tools and development scripts.

tsx supports TypeScript, JSX, TSX, and even modern ECMAScript features out of the box. It handles path aliases, decorators, and other TypeScript-specific syntax without needing a `tsconfig.json` (though it will respect one if present).

## tsx vs ts-node vs tsc

The TypeScript execution landscape has three major players, and understanding when to use each one matters.

**tsc (TypeScript Compiler)** is the official compiler from Microsoft. It reads your `tsconfig.json`, type-checks your code, and emits JavaScript files to disk. It is thorough, slow, and necessary for production builds. You would never use `tsc` to quickly run a script — that is like firing up a industrial printing press to write a grocery list.

**ts-node** was the original solution for running TypeScript directly. It hooks into Node's module system and compiles files on demand using the TypeScript compiler API. The problem is speed. ts-node performs full type checking by default, which means running a simple script can take several seconds as the compiler analyzes your entire project's type graph. You can disable type checking with `--transpile-only`, but even then ts-node is significantly slower than tsx because it uses the TypeScript compiler for transpilation rather than esbuild. ts-node also struggles with ESM modules, requiring careful configuration of `tsconfig.json` and often a separate `ts-node` section with `esm: true`.

**tsx** takes a different philosophy entirely. It never type-checks — that is your editor's job, or your CI pipeline's job. tsx only transpiles, and it does so with esbuild, which is orders of magnitude faster than the TypeScript compiler. A cold start with tsx typically adds less than 100ms of overhead. ESM works out of the box. CommonJS works out of the box. Mixed projects work out of the box. There is nothing to configure.

For development scripts, CLI tools, and rapid prototyping, tsx is the clear winner. For production builds where you need type checking and optimized output, use `tsc`. ts-node occupies an increasingly narrow middle ground.

## Zero-Config Execution

Getting started with tsx requires exactly one command:

```bash
npm install -g tsx
```

Then run any TypeScript file:

```bash
tsx my-cli-tool.ts
tsx src/migrate-database.ts
tsx scripts/generate-report.ts --format csv
```

Command-line arguments pass through transparently. Environment variables work normally. stdin and stdout behave exactly as they would with plain Node.js. If your script uses `process.argv`, `process.env`, or any Node.js API, everything works identically.

For project-local installation, add tsx as a dev dependency and reference it in your `package.json` scripts:

```json
{
  "devDependencies": {
    "tsx": "^4.0.0"
  },
  "scripts": {
    "dev": "tsx src/server.ts",
    "seed": "tsx scripts/seed-database.ts",
    "migrate": "tsx scripts/run-migrations.ts"
  }
}
```

You can also use tsx as a Node.js loader without installing it globally:

```bash
node --import tsx ./my-script.ts
```

This approach is useful in environments where global installs are restricted or when you want explicit control over the loader chain.

## Watch Mode

tsx includes a built-in watch mode that restarts your process when files change:

```bash
tsx watch src/server.ts
```

This replaces the common `nodemon + ts-node` combination that many developers use. The watch mode is intelligent — it tracks file dependencies and only triggers restarts when imported files change, not when unrelated files in the same directory are modified.

For CLI tool development, watch mode transforms the feedback loop. Change your command's handler, save the file, and tsx re-executes immediately. No waiting for compilation. No stale output from a previous build. The iteration speed approaches that of interpreted languages like Python or Ruby.

## ESM Support

ESM (ECMAScript Modules) has been a persistent pain point in the TypeScript ecosystem. Running `.ts` files with native `import`/`export` syntax through Node.js requires setting `"type": "module"` in `package.json`, configuring `tsconfig.json` with the right `module` and `moduleResolution` settings, and sometimes adding file extensions to import paths.

tsx sidesteps all of this. It handles both ESM and CommonJS transparently. You can `import` from a CommonJS package inside an ESM file, or `require` a module inside a CommonJS file, and tsx resolves it correctly. You do not need to add `.js` extensions to your TypeScript imports. You do not need to set `"type": "module"`. It simply works.

This is particularly valuable for CLI tools that depend on a mix of ESM-only packages (increasingly common in the ecosystem) and older CommonJS libraries.

## Development Workflow

The optimal workflow with tsx treats TypeScript files as directly executable scripts. Structure your CLI tools with a clear entry point:

```typescript
// src/cli.ts
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    output: { type: "string", short: "o" },
    verbose: { type: "boolean", short: "v" },
  },
});

// Your tool logic here
```

Run it during development with `tsx src/cli.ts --output result.json`. When you are ready to publish, compile with `tsc` for the distributed package. Your `package.json` points the `bin` field at the compiled JavaScript, but during development you never touch the compiler.

This two-phase approach gives you the best of both worlds: instant execution during development and optimized, type-checked output for distribution. tsx is not a replacement for the TypeScript compiler in your CI pipeline — it is a replacement for the compilation step in your inner development loop, where speed and simplicity matter most.
