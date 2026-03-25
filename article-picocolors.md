# picocolors: The 3.5x Faster chalk Alternative for CLI Tools

If you build CLI tools in Node.js, you have almost certainly used chalk. It is the go-to library for adding color to terminal output, with over 100 million weekly downloads on npm. But there is a leaner, faster alternative that has been quietly taking over: **picocolors**.

picocolors does the same core job as chalk — it colorizes terminal strings — but it does it 3.5x faster and ships in a package 14x smaller. Projects like PostCSS, Vite, Vitest, Astro, and Nuxt have already switched. Here is why you should consider it too.

## The Performance Gap

The numbers speak for themselves. In benchmarks run on Node.js 20, picocolors consistently outperforms chalk by a wide margin:

| Metric | chalk (v5) | picocolors (v1.1) |
|---|---|---|
| Package size | 44.1 kB | 3.0 kB |
| Dependencies | 1 (ansi-styles) | 0 |
| Operations/sec (simple) | ~5.2M | ~18.3M |
| Operations/sec (chained) | ~1.8M | ~6.4M |
| Install time (cold) | ~120ms | ~15ms |
| Bundle size (minified) | ~13.6 kB | ~0.9 kB |

chalk v5 moved to ESM-only, which added friction for many projects still using CommonJS. picocolors supports both ESM and CJS out of the box with zero configuration.

The performance difference comes down to architecture. chalk creates a Proxy-based chainable API that builds styling objects on every call. picocolors uses plain functions. No classes, no proxies, no prototype chains. Just functions that wrap strings in ANSI escape codes.

## API Comparison

chalk uses a chainable, object-oriented API:

```js
import chalk from 'chalk';

console.log(chalk.red('Error!'));
console.log(chalk.bold.blue('Info'));
console.log(chalk.bgYellow.black('Warning'));
console.log(chalk.rgb(255, 136, 0)('Custom color'));
```

picocolors uses simple function composition:

```js
import pc from 'picocolors';

console.log(pc.red('Error!'));
console.log(pc.bold(pc.blue('Info')));
console.log(pc.bgYellow(pc.black('Warning')));
// No RGB support — see "When chalk is still better"
```

The core difference: chalk chains methods on an object (`chalk.bold.blue()`), while picocolors nests function calls (`pc.bold(pc.blue())`). Both are readable. picocolors is just more explicit about what is happening.

Here is every color and modifier picocolors supports:

**Modifiers:** `bold`, `dim`, `italic`, `underline`, `inverse`, `hidden`, `strikethrough`

**Colors:** `black`, `red`, `green`, `yellow`, `blue`, `magenta`, `cyan`, `white`, `gray`

**Bright colors:** `blackBright`, `redBright`, `greenBright`, `yellowBright`, `blueBright`, `magentaBright`, `cyanBright`, `whiteBright`

**Background colors:** `bgBlack`, `bgRed`, `bgGreen`, `bgYellow`, `bgBlue`, `bgMagenta`, `bgCyan`, `bgWhite`, `bgBlackBright`, `bgRedBright`, `bgGreenBright`, `bgYellowBright`, `bgBlueBright`, `bgMagentaBright`, `bgCyanBright`, `bgWhiteBright`

That covers the vast majority of CLI coloring needs.

## Migrating from chalk in 5 Minutes

The migration is mechanical. Here is the complete process.

**Step 1: Swap the import.**

```diff
- import chalk from 'chalk';
+ import pc from 'picocolors';
```

**Step 2: Replace single-style calls (no changes needed).**

```js
// These are identical in both libraries
chalk.red('text')   →   pc.red('text')
chalk.bold('text')  →   pc.bold('text')
```

**Step 3: Convert chained calls to nested calls.**

```diff
- chalk.bold.red('Error')
+ pc.bold(pc.red('Error'))

- chalk.bgWhite.black.underline('Header')
+ pc.bgWhite(pc.black(pc.underline('Header')))
```

**Step 4: Handle template literals.**

```diff
- console.log(`Status: ${chalk.green('OK')} — Time: ${chalk.yellow(ms + 'ms')}`);
+ console.log(`Status: ${pc.green('OK')} — Time: ${pc.yellow(ms + 'ms')}`);
```

No changes needed here. Both work identically inside template literals.

**Step 5: Search for unsupported features and decide.**

Run a quick search across your codebase:

```bash
grep -rn "chalk\.\(hex\|rgb\|hsl\|ansi256\|level\|supportsColor\)" src/
```

If you find matches, those features do not exist in picocolors. See the next section for your options.

A find-and-replace regex handles most of the mechanical work:

```bash
# Single styles (direct replacement)
sed -i 's/chalk\.\(red\|green\|blue\|yellow\|bold\|dim\|cyan\|magenta\|white\|gray\|underline\|italic\|strikethrough\|inverse\|hidden\)/pc.\1/g' src/**/*.js

# Chained double styles like chalk.bold.red('x') → pc.bold(pc.red('x'))
# This requires manual review for triple+ chains
```

For most projects, the entire migration takes under five minutes.

## When chalk Is Still Better

picocolors is not a drop-in replacement for every chalk feature. Here is where chalk still wins:

**RGB, Hex, and HSL colors.** If your CLI needs `chalk.hex('#FF8800')('text')` or `chalk.rgb(255, 136, 0)('text')`, picocolors cannot do this. It only supports the 16 standard ANSI colors. For design-heavy CLIs or tools that match brand colors exactly, chalk is the right choice.

**256-color support.** `chalk.ansi256(208)('text')` has no picocolors equivalent.

**Color level detection API.** chalk exposes `chalk.level` (0 = no color, 1 = basic, 2 = 256, 3 = truecolor) and lets you set it programmatically. picocolors handles detection internally and does not expose it.

**Tagged template literals.** chalk supports `chalk.red\`text\`` syntax. picocolors does not.

**The rule of thumb:** if you use more than the basic 16 colors, stick with chalk. If you are just doing `red`, `green`, `bold`, and `dim` — which covers 95% of CLI tools — picocolors is the better choice.

## NO_COLOR and FORCE_COLOR Support

picocolors respects the `NO_COLOR` (https://no-color.org) and `FORCE_COLOR` environment variables out of the box. No configuration required.

```bash
# Disable all colors
NO_COLOR=1 node my-cli.js

# Force colors even in non-TTY environments (CI pipelines, piped output)
FORCE_COLOR=1 node my-cli.js
```

When `NO_COLOR` is set, every picocolors function becomes a passthrough — it returns the input string unchanged. When `FORCE_COLOR` is set, colors are applied even when stdout is not a TTY.

picocolors also checks `process.stdout.isTTY` automatically. If your output is being piped to a file or another process, colors are disabled by default. This is the correct behavior and matches what users expect.

You can also check color support programmatically:

```js
import pc from 'picocolors';

if (pc.isColorSupported) {
  console.log(pc.green('Colors are active'));
}
```

## Real-World Impact

Switching from chalk to picocolors has a measurable impact on CLI startup time, especially for tools that are invoked frequently. Vite's cold start improved noticeably after the switch because picocolors loads in under 1ms versus chalk's heavier initialization. The Vite team specifically called out the reduction in dependency weight as a motivation for the change.

PostCSS, one of the most depended-upon packages in the JavaScript ecosystem, also migrated to picocolors. When a package at that level of the dependency tree sheds weight, it cascades. Every project that depends on PostCSS — which includes virtually every modern frontend build pipeline — benefits from the smaller install footprint.

For serverless functions or AWS Lambda cold starts, where every millisecond of initialization counts, the difference between a 3 kB and 44 kB dependency is meaningful. Lambda charges by the millisecond, so faster cold starts translate directly into lower costs.

If you maintain a library that gets pulled into other people's dependency trees, using picocolors instead of chalk means you are adding 0.9 kB to their bundle instead of 13.6 kB. Your downstream users will thank you. This is especially relevant for monorepos where dozens of packages might each pull in a color library — the savings compound quickly.

It is also worth noting that picocolors has had no breaking changes since its initial release. The API surface is small enough that there is very little to break. chalk, by contrast, went through a significant breaking change in v5 when it dropped CommonJS support, which caused widespread migration headaches across the ecosystem.

## Conclusion

picocolors is not trying to replace chalk entirely. It is a focused tool that does the most common job — basic ANSI colors and modifiers — with minimal overhead. For 95% of CLI coloring needs, it is the better choice: faster, smaller, zero dependencies, and compatible with both ESM and CJS.

Install it with `npm install picocolors`, swap your imports, convert chains to nested calls, and you are done. Five minutes of work for a 3.5x performance improvement and a 14x smaller dependency.
