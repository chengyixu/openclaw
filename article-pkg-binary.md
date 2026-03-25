# Compile Your Node.js CLI to a Single Binary with pkg

Distributing a Node.js CLI tool usually means asking users to install Node.js, run `npm install -g`, and hope their environment cooperates. There is a better way. You can compile your entire application into a single executable binary that runs on Linux, macOS, and Windows with zero dependencies. The tool that makes this possible is **pkg**.

## What pkg Does

[pkg](https://github.com/vercel/pkg) is a command-line tool created by Vercel that takes your Node.js project and packages it into a standalone executable. It bundles the Node.js runtime, your source code, and your `node_modules` into one file. The user who receives that binary does not need Node.js installed. They download it, mark it executable, and run it.

This is especially useful for CLI tools, internal DevOps utilities, and any situation where you want a "download and run" experience without dependency management.

## Basic Setup

Start by installing pkg globally:

```bash
npm install -g pkg
```

Suppose you have a simple CLI tool with this structure:

```
my-cli/
  package.json
  src/
    index.js
```

Your `package.json` should have a `bin` field pointing to your entry file:

```json
{
  "name": "my-cli",
  "version": "1.0.0",
  "bin": "./src/index.js",
  "scripts": {
    "build": "pkg . --output dist/my-cli"
  }
}
```

Make sure your entry file has a shebang line at the top:

```javascript
#!/usr/bin/env node

const { Command } = require('commander');

const program = new Command();
program
  .name('my-cli')
  .version('1.0.0')
  .argument('<input>', 'file to process')
  .action((input) => {
    console.log(`Processing ${input}...`);
    // your logic here
  });

program.parse();
```

Now compile:

```bash
pkg . --output dist/my-cli
```

This produces a binary for your current platform. Run it directly:

```bash
./dist/my-cli somefile.txt
```

No `node` command needed.

## Targeting Multiple Platforms

The real power of pkg is cross-compilation. You can build binaries for Linux, macOS, and Windows from any single machine using the `--targets` flag:

```bash
pkg . --targets node18-linux-x64,node18-macos-x64,node18-win-x64 --output dist/my-cli
```

The target format is `node<version>-<platform>-<arch>`. Common values:

| Version | Platform | Architecture |
|---------|----------|-------------|
| node16  | linux    | x64         |
| node18  | macos    | x64         |
| node20  | win      | arm64       |

This produces three files in your `dist` directory:

```
dist/my-cli-linux    (Linux ELF binary)
dist/my-cli-macos    (macOS Mach-O binary)
dist/my-cli-win.exe  (Windows PE executable)
```

You can also add a `pkg` section to your `package.json` for persistent configuration:

```json
{
  "pkg": {
    "targets": ["node18-linux-x64", "node18-macos-x64", "node18-win-x64"],
    "outputPath": "dist"
  }
}
```

Then a simple `pkg .` reads the config automatically.

## Bundling Assets

If your CLI reads files at runtime (templates, config defaults, JSON schemas), pkg needs to know about them. By default, it only bundles JavaScript files that it can trace through `require()` calls. Everything else must be declared explicitly.

Add an `assets` array to the `pkg` config:

```json
{
  "pkg": {
    "assets": [
      "templates/**/*",
      "config/defaults.json"
    ]
  }
}
```

Inside your code, access these files using `__dirname` or `path.join(__dirname, ...)`. pkg intercepts filesystem calls that reference paths relative to your source and redirects them to the embedded virtual filesystem. This works with `fs.readFileSync`, `fs.readFile`, and similar methods:

```javascript
const path = require('path');
const fs = require('fs');

const templatePath = path.join(__dirname, 'templates', 'default.html');
const template = fs.readFileSync(templatePath, 'utf-8');
```

One common pitfall: dynamic path construction using variables that pkg cannot resolve at compile time will fail. Always use literal strings or `__dirname`-relative paths that pkg can statically analyze.

## Handling Native Modules

Native modules (`.node` files compiled from C/C++) are the trickiest part of pkg. Modules like `better-sqlite3`, `sharp`, or `bcrypt` include platform-specific compiled code that cannot be embedded into the virtual filesystem the same way JavaScript files can.

pkg handles this by placing native modules alongside the binary at runtime. You need to declare them in your config:

```json
{
  "pkg": {
    "assets": [
      "node_modules/better-sqlite3/build/Release/better_sqlite3.node"
    ]
  }
}
```

For cross-compilation with native modules, you must have the native module compiled for each target platform. This often means building on CI runners for each OS, or using prebuilt binaries from packages like `@mapbox/node-pre-gyp`.

If your tool does not strictly need native modules, prefer pure JavaScript alternatives. Use `sql.js` instead of `better-sqlite3`. Use `jimp` instead of `sharp`. This eliminates the entire class of native module problems.

## The Bun Alternative

Since 2024, [Bun](https://bun.sh) offers a built-in `bun build --compile` command that achieves the same result with less friction:

```bash
bun build ./src/index.js --compile --outfile dist/my-cli
```

Bun's approach has several advantages:

- **No extra tool to install** -- compilation is built into the runtime.
- **Faster startup** -- Bun-compiled binaries launch significantly faster than pkg binaries.
- **Smaller output** -- binaries are typically 30-50% smaller.
- **Better ESM support** -- pkg struggles with ES modules, while Bun handles them natively.

However, Bun has trade-offs:

- **Compatibility** -- some npm packages that rely on Node.js-specific internals may not work under Bun.
- **Cross-compilation** -- as of early 2026, Bun supports `--target` for Linux and macOS but Windows support is still maturing.
- **Ecosystem maturity** -- pkg has years of production use; edge cases are well-documented.

For new projects, try Bun first. Fall back to pkg if you hit compatibility issues or need robust Windows cross-compilation.

## Distribution via GitHub Releases

Once you have your binaries, GitHub Releases is the most straightforward distribution channel. Automate it with a GitHub Actions workflow:

```yaml
name: Release Binaries
on:
  push:
    tags: ['v*']

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 18
      - run: npm ci
      - run: npx pkg . --targets node18-linux-x64,node18-macos-x64,node18-win-x64 --output dist/my-cli
      - uses: softprops/action-gh-release@v2
        with:
          files: dist/*
```

Tag a release and push:

```bash
git tag v1.0.0
git push origin v1.0.0
```

The workflow builds all three platform binaries and attaches them to the GitHub Release page. Users visit your releases page, download the binary for their OS, and run it. No package manager required.

For an even smoother experience, add an install script to your README:

```bash
curl -fsSL https://github.com/yourname/my-cli/releases/latest/download/my-cli-linux -o my-cli
chmod +x my-cli
sudo mv my-cli /usr/local/bin/
```

## Conclusion

Compiling your Node.js CLI to a single binary removes the biggest friction point in distribution: requiring users to have a specific runtime installed. pkg gives you cross-platform compilation from a single machine with a mature, battle-tested tool. Bun offers a leaner, faster alternative for projects that can live within its compatibility boundaries. Either way, pairing compiled binaries with GitHub Releases gives your users a one-command install experience that rivals tools written in Go or Rust -- without leaving the JavaScript ecosystem.
