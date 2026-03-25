# npm pack: Preview What You're Publishing Before It Goes Live

Every npm developer has felt that gut-drop moment after running `npm publish` — did I just ship my `.env` file? Are my test fixtures bloating the package? Is the entry point even correct? The answer to all of these anxieties is a command that most developers overlook entirely: `npm pack`.

## What npm pack Actually Does

`npm pack` simulates the publish process without uploading anything to the registry. It creates a `.tgz` tarball — the exact artifact that `npm publish` would send — and drops it in your current directory. This gives you a concrete, inspectable file representing what your users will download.

```bash
npm pack
```

That single command produces something like `my-package-1.2.0.tgz`. This is not a gzip of your entire project directory. npm applies the same inclusion and exclusion rules it uses during publish, filtering out files based on your configuration. The tarball is the truth.

## Inspecting the Tarball

You can crack open the tarball with standard tools:

```bash
tar -tzf my-package-1.2.0.tgz
```

This lists every file that would land in a user's `node_modules` after installation. You are looking for two things: files that should not be there (credentials, test data, build scripts, large assets) and files that are missing (compiled output, type declarations, README).

For a quicker overview without extracting, use the `--dry-run` flag:

```bash
npm pack --dry-run
```

This prints the file list and total package size to stdout without creating the tarball at all. It is the fastest way to sanity-check your package contents during development.

## .npmignore vs the files Field

npm provides two mechanisms for controlling what goes into your package, and they interact in ways that trip up even experienced developers.

**.npmignore** works like `.gitignore` — it specifies patterns to exclude. If no `.npmignore` exists, npm falls back to `.gitignore`. This fallback is where accidents happen. Your `.gitignore` might exclude `dist/` because you do not commit build artifacts, but `dist/` is exactly what you need to publish.

The **files** field in `package.json` takes the opposite approach — it is an allowlist. Only files and directories listed in `files` will be included (plus mandatory files like `package.json`, `README`, and `LICENSE`, which are always included regardless).

```json
{
  "files": [
    "dist",
    "types"
  ]
}
```

The `files` field is the safer choice. An allowlist means new files you add to your project are excluded by default. With `.npmignore`, every new file is included unless you remember to add an exclusion rule. Forgetting to update `.npmignore` is how API keys and internal documentation end up on the public registry.

One critical detail: if you specify a `files` array, `.npmignore` is still respected within those directories. The two systems are not mutually exclusive, but in practice, using `files` alone is cleaner and less error-prone.

## Catching Accidental Publishes

The most common mistakes `npm pack` catches:

**Shipping secrets.** Environment files, `.env.local`, private keys, and CI configuration files containing tokens. If your `.gitignore` excludes these but you have no `.npmignore` or `files` field, they may still be excluded — but only because of the `.gitignore` fallback. Add a `.npmignore` for something else, and that fallback disappears. Suddenly your secrets are published.

**Bloated packages.** Test suites, fixture data, screenshot directories, coverage reports, and editor configuration. A 5 KB utility library shipping with 40 MB of test fixtures is more common than you would think. The `npm pack --dry-run` output shows total size — watch it.

**Missing files.** You renamed `lib/` to `dist/` but forgot to update the `files` field. The package publishes with zero functional code. Users install it, import it, and get a module-not-found error. Running `npm pack` and checking the tarball catches this before it reaches the registry.

**Wrong entry point.** The `main`, `module`, or `exports` fields in `package.json` point to a file that does not exist in the tarball. You can verify this by cross-referencing the pack output with your package.json configuration.

## The Dry-Run Workflow

A reliable pre-publish workflow looks like this:

```bash
# Build your project
npm run build

# Preview the package contents and size
npm pack --dry-run

# If everything looks right, create the actual tarball
npm pack

# Install it locally in another project to test
cd /tmp/test-project && npm init -y
npm install ../path-to/my-package-1.2.0.tgz

# Verify imports work
node -e "const pkg = require('my-package'); console.log(pkg)"

# Only then publish
npm publish
```

Installing from the tarball is the ultimate integration test. It confirms that your entry points resolve, your dependencies are declared correctly, and your package works as a dependency rather than as a standalone project.

## Size Optimization

Package size affects install times across every CI pipeline and developer machine that depends on your code. After running `npm pack --dry-run`, look for low-hanging fruit:

- **Source maps** in production builds — exclude them unless your package explicitly supports debugging.
- **TypeScript source files** alongside compiled output — ship `.d.ts` declaration files instead.
- **Documentation images and assets** — keep them in the repository, not the package.
- **Multiple build formats** you do not actually need — if nobody uses your UMD build, stop shipping it.

The `package-size` or `bundlephobia` tools can analyze your published package, but `npm pack` is the first line of defense because it runs before anything reaches the registry.

## CI Integration

Add `npm pack --dry-run` to your continuous integration pipeline as a validation step:

```yaml
# GitHub Actions example
- name: Verify package contents
  run: |
    npm run build
    npm pack --dry-run 2>&1 | tee pack-output.txt
    # Fail if package exceeds size threshold
    SIZE=$(npm pack --dry-run 2>&1 | tail -1 | grep -oP '[\d.]+\s*[kMG]B' | head -1)
    echo "Package size: $SIZE"
```

Some teams go further and commit the output of `npm pack --dry-run` to the repository, diffing it on every pull request. Any unexpected file additions or size increases surface in code review before they reach production.

You can also use the `--json` flag for machine-readable output:

```bash
npm pack --dry-run --json
```

This returns a JSON array with filenames, sizes, and integrity hashes — ideal for scripted assertions in CI.

## The Bottom Line

`npm publish` is a one-way door. There is no unpublish grace period you want to rely on, and every version you push is permanent in practice. `npm pack` turns that one-way door into a preview window. It costs nothing, takes seconds, and eliminates an entire category of "I shipped the wrong thing" incidents.

Make it a habit. Run it before every publish. Better yet, make your CI run it for you. The five seconds it takes will save you from the mass-email apology to your users.
