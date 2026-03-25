# .npmrc Secrets: Configuration Tips Every CLI Developer Should Know

If you've published a handful of npm packages, you've probably bumped into `.npmrc` at some point — maybe to set an auth token, maybe to fix a proxy issue. But most developers treat it as a write-once-forget-forever file. After publishing 25+ CLI tools and libraries, I've learned that a well-tuned `.npmrc` can save you from broken installs, leaked credentials, and hours of debugging. Here's everything I wish someone had told me on day one.

## Per-Project vs. Global: Know the Hierarchy

npm reads configuration from multiple `.npmrc` files, and the order matters:

1. **Project-level** — `.npmrc` in the same directory as your `package.json`
2. **User-level** — `~/.npmrc` in your home directory
3. **Global-level** — `$PREFIX/etc/npmrc` (where `$PREFIX` is your npm prefix)
4. **Built-in** — the file that ships inside npm itself (don't touch this one)

Project-level settings override user-level, which override global. This hierarchy is powerful. You can set sensible defaults globally and override them per project.

**My recommendation:** keep auth tokens and registry URLs in `~/.npmrc` (user-level), and put project-specific behavior like `save-exact` or `engine-strict` in the project `.npmrc` that gets committed to version control.

One critical warning: never commit a `.npmrc` that contains auth tokens. Add it to `.gitignore` if it holds secrets, or use environment variable interpolation (covered below).

## Registry Configuration

By default, npm points at `https://registry.npmjs.org/`. But in the real world, you often need to work with private registries, GitHub Packages, or a Verdaccio instance.

```ini
registry=https://registry.npmjs.org/

# Scoped packages can point to different registries
@mycompany:registry=https://npm.pkg.github.com
@internal:registry=https://verdaccio.internal.corp.com
```

Scoped registry configuration is one of the most underused features. If your company publishes internal packages under `@mycompany`, you can route only those packages to your private registry while everything else still pulls from the public npm registry. No need for a blanket redirect.

When using GitHub Packages, pair the scoped registry with an auth token:

```ini
@mycompany:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
```

Notice the `${GITHUB_TOKEN}` syntax — npm supports environment variable interpolation in `.npmrc`. This is the correct way to handle secrets. Never paste a raw token into a file that might end up in version control.

## Auth Token Management

Speaking of tokens, here's the pattern I use across all my projects:

```ini
//registry.npmjs.org/:_authToken=${NPM_TOKEN}
```

Set `NPM_TOKEN` in your shell profile, your CI environment variables, or a `.env` file loaded by your shell. This way your `~/.npmrc` can even be committed to a dotfiles repo without exposing credentials.

For CI/CD pipelines (GitHub Actions, GitLab CI, etc.), most platforms let you set `NPM_TOKEN` as a secret. Your publish step just works — no file generation hacks needed.

If you manage multiple registries, each one gets its own line:

```ini
//registry.npmjs.org/:_authToken=${NPM_TOKEN}
//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
//verdaccio.internal.corp.com/:_authToken=${VERDACCIO_TOKEN}
```

## save-exact: Stop the Caret Madness

By default, `npm install somepackage` saves it with a caret prefix: `^1.2.3`. This means any compatible update can be pulled on the next install. For application development, that's usually fine. For CLI tools that you ship to users, it can cause subtle, hard-to-reproduce bugs.

```ini
save-exact=true
```

With `save-exact=true`, running `npm install` pins dependencies to the exact version: `1.2.3` instead of `^1.2.3`. Combined with a lockfile, this gives you fully reproducible builds.

I enable this in every CLI project's `.npmrc`. When I want to update a dependency, I do it explicitly with `npm update` or by editing `package.json`. No surprises.

## package-lock and Lockfile Settings

```ini
package-lock=true
```

This is the default, but I mention it because some developers disable it. For published CLI tools, you want the lockfile. It ensures that `npm ci` in your CI pipeline installs exactly what you tested locally.

If you're building a library (not a CLI), some teams prefer `package-lock=false` to avoid lockfile churn in pull requests. Reasonable people disagree on this one, but for CLIs, keep it on.

## engine-strict: Enforce Node Version Requirements

If your CLI requires Node 18+, you probably have an `engines` field in `package.json`:

```json
{
  "engines": {
    "node": ">=18.0.0"
  }
}
```

But by default, npm treats this as a suggestion. Users on Node 16 can still install your package and then hit cryptic runtime errors. Fix this:

```ini
engine-strict=true
```

Now `npm install` will refuse to proceed if the user's Node version doesn't match. This is a much better experience than a mysterious `SyntaxError: Unexpected token` at runtime.

## scripts-prepend-node-path

This one is obscure but critical for CLI developers:

```ini
scripts-prepend-node-path=true
```

When npm runs lifecycle scripts (like `postinstall` or `prepare`), it prepends the path to the Node binary that npm is using. Without this, scripts might pick up a different Node version from the user's `PATH`, leading to version mismatch bugs that are incredibly painful to debug.

This became the default in npm 6+, but if you support older npm versions or want to be explicit, set it.

## Cache Settings

npm caches downloaded packages in `~/.npm`. You can customize this:

```ini
cache=/custom/path/to/cache
prefer-offline=true
```

`prefer-offline=true` tells npm to use cached packages when available instead of hitting the network. This speeds up installs significantly, especially in CI environments where you persist the cache between runs.

For CI, combine this with `npm ci` for the fastest possible installs:

```yaml
# GitHub Actions example
- uses: actions/cache@v3
  with:
    path: ~/.npm
    key: npm-${{ hashFiles('package-lock.json') }}
- run: npm ci --prefer-offline
```

## Proxy Configuration

If you're behind a corporate proxy, these settings are essential:

```ini
proxy=http://proxy.corp.com:8080
https-proxy=http://proxy.corp.com:8080
noproxy=localhost,127.0.0.1,.internal.corp.com
```

Set these in your user-level `~/.npmrc`. The `noproxy` field accepts comma-separated hostnames and domain patterns for addresses that should bypass the proxy.

A common gotcha: some corporate proxies use self-signed certificates. If you hit `UNABLE_TO_VERIFY_LEAF_SIGNATURE` errors:

```ini
strict-ssl=false
```

Only use this as a last resort, and only in your user-level `.npmrc` — never ship it in a project. The better fix is to set the `cafile` option pointing to your corporate CA certificate:

```ini
cafile=/path/to/corporate-ca.crt
```

## Bonus Tips from the Trenches

**Suppress fund and audit messages** in CI where they just add noise:

```ini
fund=false
audit=false
```

**Set a default license and author** so `npm init` is faster:

```ini
init-author-name=Your Name
init-author-email=you@example.com
init-license=MIT
```

**Increase network timeout** for flaky connections:

```ini
fetch-retries=5
fetch-retry-mintimeout=20000
```

## My Production .npmrc Template

Here's what I drop into every new CLI project:

```ini
save-exact=true
engine-strict=true
package-lock=true
fund=false
```

And in my global `~/.npmrc`:

```ini
//registry.npmjs.org/:_authToken=${NPM_TOKEN}
init-author-name=Your Name
init-license=MIT
prefer-offline=true
```

Simple, secure, and it eliminates an entire class of "works on my machine" bugs. The `.npmrc` file is one of those small things that compounds over time. Set it up right once, and every package you publish benefits.
