# npm link: Test Your CLI Tool Locally Before Publishing

You just built a CLI tool. It works when you run `node index.js`, but you need to test it as if it were installed globally — with the actual binary name, proper PATH resolution, and real-world conditions. Publishing to npm just to test is reckless. `npm link` exists to solve exactly this problem.

## What npm link Actually Does

`npm link` creates symbolic links that trick your system into thinking a package is installed globally, even though it lives in your local project directory. It works in two steps.

**Step 1: Register your package globally.**

Navigate to your CLI tool's directory and run:

```bash
cd ~/projects/my-cli-tool
npm link
```

This creates a symlink from the global `node_modules` folder to your project directory. On macOS/Linux, the global folder is typically `/usr/local/lib/node_modules`. On Windows, it lives under `%AppData%/npm/node_modules`. If your `package.json` has a `bin` field, npm also symlinks the binary into your PATH.

**Step 2: Use the linked package in another project.**

If you want to test your package as a dependency in a separate project:

```bash
cd ~/projects/some-other-project
npm link my-cli-tool
```

This creates a symlink from that project's `node_modules/my-cli-tool` back to your source directory.

For CLI tools, Step 1 alone is usually enough. After running `npm link` in your tool's directory, the binary is available system-wide.

## Symlink Mechanics Under the Hood

Understanding the symlink chain prevents confusion when things break.

When you run `npm link` in a package with this `package.json`:

```json
{
  "name": "my-cli-tool",
  "version": "1.0.0",
  "bin": {
    "mycli": "./bin/cli.js"
  }
}
```

Two symlinks are created:

1. `/usr/local/lib/node_modules/my-cli-tool` -> `~/projects/my-cli-tool`
2. `/usr/local/bin/mycli` -> `/usr/local/lib/node_modules/my-cli-tool/bin/cli.js`

Every change you make to your source files is immediately reflected when you run `mycli` because there is no copy — it is a direct symlink to your working directory. No rebuild, no reinstall.

Verify the links exist:

```bash
ls -la $(npm root -g)/my-cli-tool
which mycli
```

## A Complete Workflow

Here is a realistic development cycle for a CLI tool called `logfmt`:

```bash
# Initialize the project
mkdir logfmt && cd logfmt
npm init -y

# Add the bin field to package.json
npx json -I -f package.json -e 'this.bin={"logfmt":"./bin/cli.js"}'

# Create the entry point
mkdir bin
cat > bin/cli.js << 'EOF'
#!/usr/bin/env node
const args = process.argv.slice(2);
console.log(`logfmt v1.0.0 — formatting ${args[0] || 'stdin'}`);
EOF

chmod +x bin/cli.js

# Link it globally
npm link

# Test it from anywhere
cd /tmp
logfmt myfile.log
# Output: logfmt v1.0.0 — formatting myfile.log
```

Every edit to `~/projects/logfmt/bin/cli.js` takes effect immediately. No reinstallation necessary.

## Debugging Linked Packages

**Problem: "command not found" after linking.**

Check that npm's global bin directory is in your PATH:

```bash
npm bin -g
# /usr/local/bin (or ~/.npm-global/bin if you changed prefix)
echo $PATH | tr ':' '\n' | grep -i npm
```

If the global bin is missing from PATH, add it to your shell config:

```bash
export PATH="$(npm prefix -g)/bin:$PATH"
```

**Problem: Wrong version runs after linking.**

Another globally installed copy may shadow your linked version:

```bash
npm ls -g my-cli-tool
which -a mycli
```

Remove the conflicting installation with `npm uninstall -g my-cli-tool`, then re-link.

**Problem: Module not found errors in the linked package.**

Symlinked packages resolve `node_modules` relative to the real file location, not the symlink location. If your tool depends on packages installed in the consuming project, they will not be found. Install all dependencies in your tool's own directory:

```bash
cd ~/projects/my-cli-tool
npm install
```

**Problem: Link disappears after `npm install`.**

Running `npm install` in a consuming project can overwrite symlinks with registry versions. Re-run `npm link my-cli-tool` after any `npm install` in the consuming project.

## Unlinking

When you are done testing, clean up:

```bash
# Remove the global link
cd ~/projects/my-cli-tool
npm unlink

# Or remove it from a consuming project
cd ~/projects/some-other-project
npm unlink my-cli-tool
```

To verify removal:

```bash
npm ls -g --depth=0 | grep my-cli-tool
# Should return nothing
```

## Alternatives to npm link

`npm link` has known issues with peer dependencies, monorepos, and disappearing links. Two alternatives handle edge cases better.

**yalc** creates a local package registry on your machine. Instead of symlinks, it copies built artifacts:

```bash
npm install -g yalc

# In your CLI tool directory
cd ~/projects/my-cli-tool
yalc publish

# In the consuming project
cd ~/projects/some-other-project
yalc add my-cli-tool
```

Updates require running `yalc push` from the tool directory. The advantage is that yalc simulates a real install — no symlink quirks, proper dependency resolution, and it survives `npm install`.

**npm pack** creates a tarball identical to what npm would publish, and you install it directly:

```bash
cd ~/projects/my-cli-tool
npm pack
# Creates my-cli-tool-1.0.0.tgz

cd ~/projects/some-other-project
npm install ~/projects/my-cli-tool/my-cli-tool-1.0.0.tgz
```

This is the closest simulation to a real npm install. The downside is that you must re-pack and reinstall after every change.

## Common Pitfalls

**Forgetting the shebang line.** Without `#!/usr/bin/env node` at the top of your entry file, the system tries to execute JavaScript as a shell script. You get syntax errors that look completely unrelated.

**File permissions.** On Unix systems, your CLI entry point must be executable. Run `chmod +x bin/cli.js` before linking.

**Multiple Node versions.** If you use nvm or fnm and switch Node versions, global links belong to the previous version's prefix. Re-run `npm link` after switching.

**Monorepo confusion.** In workspaces, `npm link` can create circular or conflicting symlinks. Use the workspace protocol (`"my-cli-tool": "workspace:*"`) instead of npm link within the same monorepo.

## When to Use Each Approach

Use `npm link` for rapid iteration on CLI tools during active development. Use `yalc` when symlink issues cause dependency resolution problems or when testing in multiple projects simultaneously. Use `npm pack` for final pre-publish validation to confirm the package tarball contains exactly what you expect.

Start with `npm link`. Switch to alternatives only when it breaks. For most CLI tools, it never does.
