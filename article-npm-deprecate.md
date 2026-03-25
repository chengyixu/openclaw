# npm deprecate: How to Gracefully Sunset Your CLI Tool

When a CLI tool has run its course — whether you've built a better replacement, the underlying API has shut down, or the project is no longer maintained — you owe your users a clean exit. Silently abandoning a package leaves developers stranded. A graceful deprecation guides them forward. Here's the complete workflow.

## Deprecate vs. Unpublish: Know the Difference

npm gives you two levers, and choosing the wrong one causes real pain.

**`npm deprecate`** marks a package (or specific versions) with a warning message. The package remains installable. Users see the warning on `npm install` and on the npmjs.com page, but nothing breaks. Existing CI pipelines keep working. This is almost always what you want.

**`npm unpublish`** removes the package entirely. After unpublish, `npm install your-tool` fails hard. Every project that depends on it breaks on the next clean install. npm restricts unpublish to packages published less than 72 hours ago, or packages with no dependents. Even when allowed, it's a destructive act. Use it only for accidental publishes or security incidents — never as a retirement strategy.

The rule is simple: **deprecate to retire, unpublish to erase mistakes.**

## Step 1: Announce Before You Act

Before touching npm, communicate through every channel your users might check:

- **GitHub**: Open an issue titled "Deprecation Notice" and pin it. Update the README with a banner at the top.
- **Changelog**: Add a dated deprecation entry explaining why and what to use instead.
- **Twitter/Blog**: If the tool has any community, post there too.

Give users a timeline. Two to four weeks of advance notice is reasonable for small tools. Larger ecosystems may need months.

## Step 2: Add In-Tool Migration Messages

The most effective deprecation notice is one your users cannot miss — a message printed every time they run the tool. Publish a final minor version that includes a startup warning:

```javascript
#!/usr/bin/env node

const chalk = require('chalk');

console.warn(
  chalk.yellow.bold('\n--- DEPRECATION NOTICE ---')
);
console.warn(
  chalk.yellow(
    'This tool is deprecated and will no longer receive updates.'
  )
);
console.warn(
  chalk.yellow(
    'Please migrate to @newscope/better-tool: https://github.com/you/better-tool'
  )
);
console.warn(
  chalk.yellow(
    'Migration guide: https://github.com/you/better-tool/blob/main/MIGRATING.md\n'
  )
);

// ... rest of your CLI continues to work normally
```

Key principles for in-tool messages:

- **Don't break functionality.** The tool should still work. A deprecation notice that crashes the process will anger users, not guide them.
- **Include a direct link** to the replacement tool or migration guide.
- **Be specific about the timeline.** "This tool will stop working after June 2026" is better than "soon."
- **Print to stderr**, not stdout, so the warning doesn't corrupt piped output. Use `console.warn` or `process.stderr.write`.

Publish this version with a minor version bump (e.g., 2.4.0 to 2.5.0), not a major. You want existing semver ranges to pick it up automatically.

## Step 3: Run the Deprecation Command

Once the advance notice period is over, deprecate on npm:

```bash
# Deprecate all versions
npm deprecate your-tool "This package is deprecated. Use @newscope/better-tool instead. Migration guide: https://example.com/migrate"

# Deprecate specific versions (useful for security issues in old majors)
npm deprecate your-tool@"< 2.0.0" "Versions below 2.0 have a known vulnerability. Upgrade to 2.x or switch to @newscope/better-tool."
```

The message appears in yellow when anyone installs the package:

```
npm warn deprecated your-tool@2.5.0: This package is deprecated. Use @newscope/better-tool instead.
```

Keep the message under 200 characters for readability. Always include the replacement name and a URL.

## Step 4: Write a Migration Guide

A deprecation without a migration path is just abandonment with extra steps. Create a `MIGRATING.md` in the replacement repo covering:

1. **Command mapping.** If the old tool used `oldtool build --minify`, show the equivalent in the new tool.
2. **Config file changes.** If configuration files differ, provide a conversion script or at minimum a side-by-side comparison.
3. **Breaking changes.** Be explicit about what behaves differently.
4. **Automated migration.** If possible, ship a codemod or a `migrate` subcommand in the new tool that reads the old config format.

```bash
# Ideal: the new tool handles migration automatically
npx @newscope/better-tool migrate --from your-tool
```

## Step 5: Redirect at the Registry Level

Update the deprecated package's `package.json` to point users to the new home:

```json
{
  "name": "your-tool",
  "version": "2.5.1",
  "deprecated": "Use @newscope/better-tool instead",
  "homepage": "https://github.com/you/better-tool",
  "repository": "https://github.com/you/better-tool"
}
```

Publish this final version. Now the npmjs.com page itself links to the replacement.

## Step 6: Maintain a Security Window

Even after deprecation, you have a residual responsibility. If a critical security vulnerability is discovered in your deprecated package:

- Publish a patch that fixes the vulnerability.
- Update the deprecation message to urge immediate migration.
- Consider narrowing the deprecation to only affect the vulnerable versions if the fix is clean.

Set a hard cutoff. Six months post-deprecation is reasonable. After that, archive the GitHub repo (read-only mode) and stop monitoring.

## The Complete Timeline

| Week | Action |
|------|--------|
| 0 | Announce deprecation on GitHub, changelog, social media |
| 1 | Publish final minor version with in-tool warning and migration links |
| 2-4 | Support users through migration, answer issues |
| 4 | Run `npm deprecate` with clear message |
| 4 | Publish final version with updated homepage pointing to replacement |
| 26 | Archive the GitHub repository |

## Common Mistakes

**Breaking the tool immediately.** Users who pin exact versions or use lockfiles won't see your warning for weeks. Keep the tool functional.

**Vague deprecation messages.** "This package is deprecated" with no alternative helps nobody. Always name the replacement and link to docs.

**Deprecating without a replacement.** If there is no replacement, say so honestly and explain why the tool is no longer needed.

**Forgetting scoped installs.** If people use `npx your-tool`, they bypass lockfiles and always get the latest. Make sure the latest version has the warning.

## Conclusion

Deprecating a CLI tool is a responsibility, not a formality. The `npm deprecate` command is just one step in a process that starts with clear communication and ends with a fully archived project. Do it right, and your users remember you as someone who cared about their developer experience — even on the way out.
