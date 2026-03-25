# JSR: Deno's New JavaScript Registry — Should npm Worry?

For over a decade, npm has been the undisputed package registry for the JavaScript ecosystem. With over two million packages and billions of weekly downloads, it is the backbone of modern web development. But in early 2024, Deno introduced JSR — the JavaScript Registry — a ground-up rethinking of what a package registry should look like in a post-CommonJS, TypeScript-native, multi-runtime world.

So what exactly is JSR, how does it differ from npm, and should the npm ecosystem be concerned? Let us break it all down.

## What Is JSR?

JSR (jsr.io) is an open-source package registry built by the Deno team. It is designed from scratch to be TypeScript-first, ESM-only, and cross-runtime compatible. Unlike npm, which evolved organically from the Node.js ecosystem and still carries legacy baggage from the CommonJS era, JSR was built with modern JavaScript standards baked in from day one.

The registry is free to use, open source under the MIT license, and backed by Deno Land Inc. It launched in public beta in early 2024 and has been gaining traction steadily since.

The core philosophy is simple: publishing JavaScript packages should be easier, safer, and more transparent than it is today.

## How JSR Differs from npm

At first glance, JSR looks like "another npm." But the differences run deep.

### TypeScript-First, Not TypeScript-Adjacent

With npm, publishing a TypeScript package means you compile to JavaScript, generate `.d.ts` declaration files, configure your `tsconfig.json` export maps, and hope your consumers can resolve everything correctly. It is a multi-step process riddled with gotchas.

JSR flips this model. You publish TypeScript source code directly. JSR handles transpilation on the server side. When someone installs your package in a Deno project, they get the raw TypeScript. When someone consumes it in a Node.js project via npm compatibility, JSR auto-generates the JavaScript and type declarations for them.

This means:
- No build step before publishing
- No manual `.d.ts` generation
- No misconfigured type exports
- Consumers always get correct, up-to-date types

For library authors, this is a massive reduction in friction. The number of npm packages with broken or missing type declarations is staggering. JSR eliminates that entire category of problems.

### ESM Only

JSR only supports ECMAScript modules. There is no CommonJS. No `require()`. No dual-package hazard.

This is a bold stance. Millions of npm packages still use CommonJS, and many Node.js projects still rely on `require`. But JSR is making a bet that ESM is the present and future. Node.js has supported ESM natively since version 12, and every major runtime — Deno, Bun, Cloudflare Workers — is ESM-first.

By going ESM-only, JSR avoids the single biggest source of interoperability pain in the npm ecosystem: the CJS/ESM dual-package problem that has caused years of headaches for package maintainers.

### The JSR Score System

One of JSR's most innovative features is the JSR Score — a transparent quality metric assigned to every package. The score is calculated based on objective criteria:

- **Has a description** — basic metadata completeness
- **Has docs/examples** — whether the README or module docs are useful
- **Has TypeScript types** — which is almost always true since you publish TS directly
- **No slow types** — whether your exported types can be resolved quickly without deep inference
- **Cross-runtime compatible** — whether the package avoids runtime-specific APIs

Each criterion contributes to a score out of 100. The score is displayed prominently on every package page.

This is a deliberate design choice. npm has no built-in quality signal. You rely on download counts, GitHub stars, and gut feeling. JSR gives you an objective, automated assessment. It nudges authors toward better practices — write docs, avoid slow types, support multiple runtimes — by making quality visible and quantifiable.

The "no slow types" criterion deserves special mention. In large TypeScript codebases, certain type patterns (deeply nested generics, complex conditional types, heavy inference chains) can make the type checker grind to a halt. JSR actively penalizes these patterns, encouraging authors to write simpler, faster-to-resolve type signatures.

## Publishing to JSR

Publishing a package to JSR is remarkably straightforward.

First, you create a `jsr.json` (or add JSR fields to your `deno.json`) file:

```json
{
  "name": "@myorg/my-package",
  "version": "1.0.0",
  "exports": "./mod.ts"
}
```

Then you run:

```bash
npx jsr publish
```

Or, if you use Deno:

```bash
deno publish
```

That is it. No build step. No compiling TypeScript to JavaScript. No generating declaration files. No configuring `package.json` with `main`, `module`, `types`, `exports` maps, and conditional exports. You point at your TypeScript entry file and publish.

JSR handles:
- Transpiling to JavaScript for npm consumers
- Generating `.d.ts` files
- Validating your types are fast to resolve
- Calculating your JSR Score
- Hosting the documentation auto-generated from your JSDoc comments

The scoped naming convention (`@scope/package`) is mandatory. Every package must belong to a scope, which prevents name-squatting — one of npm's oldest and most persistent problems.

## Cross-Runtime Support

JSR was designed for a world where JavaScript runs everywhere, not just in Node.js. Packages on JSR are expected to work across:

- **Deno** — first-class support, native integration
- **Node.js** — via npm compatibility layer (JSR packages can be installed with `npx jsr add @scope/package`, which adds them to your `node_modules`)
- **Bun** — works through the same npm compatibility mechanism
- **Cloudflare Workers, browsers, and other runtimes** — as long as the package sticks to standard Web APIs

JSR encourages authors to use Web Standard APIs (fetch, URL, crypto, streams) instead of runtime-specific APIs (like Node's `fs` or `child_process`). The JSR Score rewards cross-runtime compatibility, creating a positive incentive loop.

For Node.js users, JSR provides a compatibility layer. You can add JSR packages to a Node project by running:

```bash
npx jsr add @std/path
```

This generates an npm-compatible package in your `node_modules` with proper `package.json`, transpiled JavaScript, and type declarations. Your existing Node.js tooling (webpack, esbuild, tsc) works without changes.

## The Standard Library Advantage

JSR ships with `@std` — a curated standard library maintained by the Deno team. This includes battle-tested modules for common tasks:

- `@std/path` — cross-platform path manipulation
- `@std/fs` — file system utilities
- `@std/http` — HTTP server helpers
- `@std/testing` — assertion and testing utilities
- `@std/encoding` — base64, hex, and other encodings

These packages are high-quality, well-documented, and cross-runtime where possible. They serve as both a useful toolkit and a reference implementation for how JSR packages should be structured.

npm has never had an official standard library. The ecosystem relies on community packages of wildly varying quality — which is both npm's greatest strength (innovation) and its greatest weakness (fragmentation, security risks, left-pad incidents).

## Should npm Worry?

The honest answer: not yet, but the trajectory matters.

npm's dominance is built on network effects. Two million packages. Hundreds of billions of downloads. Deep integration with every CI/CD pipeline, every build tool, every tutorial. You cannot dislodge that overnight.

But JSR is not trying to replace npm head-on. It is positioning itself as the better option for new packages — especially TypeScript libraries, cross-runtime utilities, and anything targeting the modern ESM-first ecosystem. Every month, more developers encounter the pain points JSR was designed to solve: broken type declarations, CJS/ESM conflicts, publish configuration nightmares.

The competitive pressure is healthy. npm (now owned by GitHub, which is owned by Microsoft) has been slow to innovate on the registry side. JSR forces the conversation about what a modern registry should look like.

If you are starting a new library today and your audience includes Deno or Bun users, JSR is worth serious consideration. If you are maintaining an existing npm package with millions of dependents, there is no urgency to migrate. But keep an eye on this space — the JavaScript registry landscape is evolving for the first time in a decade, and that benefits everyone.

## Conclusion

JSR represents the most meaningful challenge to npm's monopoly since Yarn changed how we think about package managers. It does not try to compete on package count. Instead, it competes on developer experience: simpler publishing, better types, transparent quality, and a forward-looking bet on ESM and cross-runtime JavaScript.

Whether JSR becomes the new default or simply pushes npm to improve, the JavaScript ecosystem wins either way. The era of "just npm install and pray the types work" might finally be coming to an end.
