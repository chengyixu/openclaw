# Node.js Single Executable Applications: Distribute CLI Tools Without Node

Node.js has always had a distribution problem. You build a brilliant CLI tool, but every user needs Node.js installed to run it. That friction kills adoption. With Node 20, the Single Executable Applications (SEA) feature changes the game entirely — you can now compile your Node.js application into a standalone binary that runs without any runtime dependency.

## What Are Single Executable Applications?

SEA is a built-in Node.js feature (stable as of Node 20) that lets you inject a JavaScript bundle into the Node.js binary itself. The result is a single executable file that contains both the runtime and your application code. Users download one file, mark it executable, and run it. No `npm install`, no version conflicts, no `nvm` gymnastics.

The mechanism is straightforward: Node.js generates a "blob" from your prepared JavaScript, then a tool called **postject** injects that blob into a copy of the `node` binary. When the modified binary launches, it detects the injected resource and executes your code instead of entering the REPL.

## Step-by-Step Walkthrough

### 1. Prepare Your Application

Start with a single-file entry point. If your project uses multiple files, bundle them first with esbuild or webpack.

```javascript
// cli.js
const { parseArgs } = require('node:util');
const { readFileSync } = require('node:fs');

const { values } = parseArgs({
  options: {
    file: { type: 'string', short: 'f' },
    count: { type: 'boolean', short: 'c' },
  },
});

if (!values.file) {
  console.error('Usage: linecounter -f <file> [-c]');
  process.exit(1);
}

const content = readFileSync(values.file, 'utf-8');
const lines = content.split('\n');

if (values.count) {
  console.log(`${lines.length} lines`);
} else {
  lines.forEach((line, i) => console.log(`${i + 1}: ${line}`));
}
```

### 2. Create the SEA Configuration

Create a `sea-config.json` file:

```json
{
  "main": "cli.js",
  "output": "sea-prep.blob",
  "disableExperimentalSEAWarning": true,
  "useSnapshot": false,
  "useCodeCache": true
}
```

Setting `useCodeCache` to `true` speeds up startup by pre-compiling the JavaScript. The `disableExperimentalSEAWarning` flag suppresses the warning banner that would otherwise print on every execution.

### 3. Generate the Blob

```bash
node --experimental-sea-config sea-config.json
```

This produces `sea-prep.blob` — a binary blob containing your bundled application code and optional code cache.

### 4. Create the Executable

Copy the Node.js binary and inject the blob:

```bash
# macOS
cp $(command -v node) linecounter
codesign --remove-signature linecounter
npx postject linecounter NODE_SEA_BLOB sea-prep.blob \
  --sentinel-fuse NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2 \
  --macho-segment-name NODE_SEA
codesign --sign - linecounter

# Linux
cp $(command -v node) linecounter
npx postject linecounter NODE_SEA_BLOB sea-prep.blob \
  --sentinel-fuse NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2

# Windows
node -e "require('fs').copyFileSync(process.execPath, 'linecounter.exe')"
npx postject linecounter.exe NODE_SEA_BLOB sea-prep.blob ^
  --sentinel-fuse NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2
```

### 5. Run It

```bash
./linecounter -f package.json -c
# Output: 42 lines
```

No Node.js required on the target machine.

## Code Signing

On macOS, you must remove the existing signature before injection and re-sign afterward. For distribution, replace the ad-hoc `--sign -` with a proper Developer ID certificate:

```bash
codesign --sign "Developer ID Application: Your Name" linecounter
```

On Windows, use `signtool` from the Windows SDK to sign the resulting `.exe`. Without signing, users will see SmartScreen warnings that deter adoption.

## Cross-Compilation

SEA does not natively support cross-compilation. The injected blob is platform-agnostic JavaScript, but the binary itself is platform-specific. To produce binaries for Linux, macOS, and Windows, you need to run the injection step on each target platform — or use CI.

A practical GitHub Actions workflow:

```yaml
strategy:
  matrix:
    os: [ubuntu-latest, macos-latest, windows-latest]
steps:
  - uses: actions/setup-node@v4
    with:
      node-version: '22'
  - run: node --experimental-sea-config sea-config.json
  - run: node scripts/inject.js  # platform-specific injection logic
  - uses: actions/upload-artifact@v4
    with:
      name: binary-${{ matrix.os }}
      path: dist/
```

## SEA vs. pkg vs. Bun Compile

### pkg (Vercel)

pkg was the de facto solution for years, but it was deprecated in 2023. It used a modified Node.js binary and supported cross-compilation out of the box. If you have existing pkg-based workflows, migration to SEA is straightforward — the biggest change is losing cross-compilation convenience.

### Bun Compile

Bun's `bun build --compile` produces smaller binaries (often 30-50% smaller than SEA) and supports cross-compilation natively with `--target`:

```bash
bun build cli.js --compile --target=bun-linux-x64 --outfile linecounter
```

Bun compiles faster and produces leaner output. However, Bun's Node.js compatibility is not 100%. If your tool depends on specific Node.js APIs — `node:vm`, `node:inspector`, native addons via `node-gyp` — SEA is the safer choice.

### Comparison Table

| Feature | Node SEA | pkg (deprecated) | Bun compile |
|---|---|---|---|
| Runtime | Node.js | Modified Node | Bun |
| Binary size (hello world) | ~85 MB | ~45 MB | ~50 MB |
| Cross-compile | No | Yes | Yes |
| Native addons | Yes | Limited | No |
| Startup time | ~50ms | ~80ms | ~10ms |
| V8 snapshots | Yes | No | N/A |
| Active development | Yes | No | Yes |

## Limitations and Gotchas

**Binary size.** SEA binaries inherit the full Node.js binary size. A trivial "hello world" application produces an 85 MB executable. This is the single biggest complaint. V8 snapshots (`useSnapshot: true`) can improve startup time but do not reduce file size. For size-sensitive distribution, Bun compile wins decisively.

**No `require` of dynamic paths.** If your code uses `require(variable)` where the path is computed at runtime, SEA cannot bundle those modules. Use static imports or bundle everything with esbuild beforehand.

**`__dirname` and `__filename`.** Inside a SEA binary, these do not point to the original source files. Use `process.execPath` to locate the binary, and ship assets using the SEA asset API:

```javascript
const { getAsset } = require('node:sea');
const template = getAsset('template.html', 'utf-8');
```

Assets are declared in `sea-config.json`:

```json
{
  "main": "cli.js",
  "output": "sea-prep.blob",
  "assets": {
    "template.html": "src/template.html"
  }
}
```

**Native addons.** While SEA supports native addons, the `.node` files cannot be embedded in the binary. They must be distributed alongside it or loaded from a known path.

**No REPL fallback.** A SEA binary always runs the injected script. It cannot be used as a general-purpose `node` command.

## When to Use SEA

SEA is the right choice when you need guaranteed Node.js API compatibility, your team already works in the Node ecosystem, and your users cannot be expected to install Node.js. Internal enterprise tools, downloaded CLI utilities, and CI pipeline binaries are all strong use cases.

For public-facing tools where binary size matters and you can tolerate Bun's compatibility gaps, `bun build --compile` produces a better end-user experience. For projects that need both small binaries and full Node compatibility, consider Deno's `deno compile`, which produces ~60 MB binaries with excellent Node compatibility via its compatibility layer.

The SEA feature represents Node.js finally solving its oldest distribution pain point. It is not the smallest or fastest option, but it is the most compatible — and for many teams, compatibility is what matters most.
