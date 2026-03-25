# Making CLI Output Beautiful: boxen, figures, and cli-table3

Terminal output doesn't have to be a wall of monospace text. With three focused libraries — `boxen`, `figures`, and `cli-table3` — you can turn any Node.js CLI tool into something that looks polished, communicates clearly, and feels professional. This guide walks through each library, shows how they combine, and covers the fallback strategies that keep things working on every terminal.

## Why Bother With Pretty Output?

A CLI tool that dumps raw text forces users to parse meaning from noise. A tool that uses visual hierarchy — boxes for important messages, checkmarks for success, tables for structured data — lets users scan and act faster. It's the same principle behind good web design, just applied to a 80-column grid.

The investment is small. These three packages total under 200KB and require zero configuration to start using.

## boxen: Draw Attention With Boxes

`boxen` wraps text in a configurable box drawn with Unicode box-drawing characters. It's ideal for welcome messages, warnings, version update notices, and any output that needs to stand apart from the surrounding log stream.

```bash
npm install boxen
```

```js
import boxen from 'boxen';

const message = boxen('Deploy complete!\nAll 14 services are healthy.', {
  padding: 1,
  margin: 1,
  borderStyle: 'round',
  borderColor: 'green',
  title: 'Status',
  titleAlignment: 'center',
});

console.log(message);
```

This produces a rounded green box with internal padding and a centered title. The output is immediately recognizable as "the important part" of whatever just ran.

### Key Options

- **`borderStyle`** — Choose from `single`, `double`, `round`, `bold`, `singleDouble`, `doubleSingle`, `classic`, or pass a custom object defining each corner and edge character.
- **`padding`** and **`margin`** — Accept a number (applied to all sides) or an object with `top`, `right`, `bottom`, `left` for fine control.
- **`borderColor`** and **`backgroundColor`** — Support named colors, hex values, and RGB arrays. Colors are rendered through `chalk` under the hood.
- **`textAlignment`** — Set to `left`, `center`, or `right` to align content within the box.
- **`float`** — Position the box `left`, `center`, or `right` within the terminal width.
- **`width`** and **`fullscreen`** — Force a specific width or stretch to fill the terminal.

A common pattern in real tools is using boxen for update notifications:

```js
import boxen from 'boxen';

function checkForUpdate(current, latest) {
  if (current !== latest) {
    console.log(boxen(
      `Update available: ${current} → ${latest}\nRun "npm i -g mytool" to update`,
      { padding: 1, borderColor: 'yellow', borderStyle: 'round' }
    ));
  }
}
```

## figures: Cross-Platform Unicode Symbols

Terminals vary wildly in Unicode support. `figures` provides a curated set of common symbols — checkmarks, crosses, arrows, bullets, warning signs — with automatic fallback to ASCII equivalents on terminals that can't render Unicode (like `cmd.exe` on older Windows).

```bash
npm install figures
```

```js
import figures from 'figures';

console.log(`${figures.tick} Tests passed`);
console.log(`${figures.cross} Lint failed`);
console.log(`${figures.warning} 3 deprecation warnings`);
console.log(`${figures.arrowRight} Next: run migrations`);
console.log(`${figures.bullet} Item one`);
console.log(`${figures.info} Server listening on port 3000`);
```

On a Unicode-capable terminal, you get clean symbols like `✔`, `✖`, `⚠`, `→`. On a limited terminal, they degrade gracefully to `√`, `×`, `‼`, `>`. Your output stays meaningful either way.

### Useful Symbols for CLI Tools

| Symbol | figures key | Unicode | Fallback |
|--------|------------|---------|----------|
| Checkmark | `tick` | ✔ | √ |
| Cross | `cross` | ✖ | × |
| Warning | `warning` | ⚠ | ‼ |
| Info | `info` | ℹ | i |
| Arrow right | `arrowRight` | → | > |
| Pointer | `pointer` | ❯ | > |
| Bullet | `bullet` | ● | * |
| Heart | `heart` | ♥ | ♥ |
| Star | `star` | ★ | * |

Combine figures with `chalk` for colored status output:

```js
import chalk from 'chalk';
import figures from 'figures';

const ok = (msg) => console.log(chalk.green(`${figures.tick} ${msg}`));
const fail = (msg) => console.log(chalk.red(`${figures.cross} ${msg}`));
const warn = (msg) => console.log(chalk.yellow(`${figures.warning} ${msg}`));

ok('Config loaded');
warn('No .env file found, using defaults');
fail('Database connection refused');
```

## cli-table3: Structured Data in Columns

When your CLI returns lists, comparisons, or any multi-field data, a table is the clearest format. `cli-table3` renders bordered or borderless tables that adapt to content width.

```bash
npm install cli-table3
```

```js
import Table from 'cli-table3';

const table = new Table({
  head: ['Package', 'Version', 'Size', 'Status'],
  style: { head: ['cyan'] },
});

table.push(
  ['boxen', '7.1.1', '18KB', 'installed'],
  ['figures', '6.0.1', '4KB', 'installed'],
  ['cli-table3', '0.6.4', '32KB', 'installed'],
);

console.log(table.toString());
```

### Advanced Features

**Column widths and truncation** — Prevent wide data from blowing out the layout:

```js
const table = new Table({
  colWidths: [20, 10, 40],
  wordWrap: true,
});
```

**Spanning cells** — Merge cells across columns or rows for grouped layouts:

```js
table.push(
  [{ colSpan: 3, content: 'Build Summary', hAlign: 'center' }],
  ['Target', 'Duration', 'Result'],
  ['linux-x64', '4.2s', 'passed'],
  ['darwin-arm64', '3.8s', 'passed'],
);
```

**Borderless compact style** — For output that reads more like aligned columns:

```js
const table = new Table({
  chars: { top: '', 'top-mid': '', 'top-left': '', 'top-right': '',
           bottom: '', 'bottom-mid': '', 'bottom-left': '', 'bottom-right': '',
           left: '', 'left-mid': '', mid: '', 'mid-mid': '',
           right: '', 'right-mid': '', middle: '  ' },
  style: { 'padding-left': 0, 'padding-right': 0 },
});
```

## Combining All Three

The real power shows when you use these together. Here's a deployment summary screen from one of our tools:

```js
import boxen from 'boxen';
import figures from 'figures';
import Table from 'cli-table3';
import chalk from 'chalk';

function deployReport(services) {
  const table = new Table({
    head: ['Service', 'Status', 'Time'],
    style: { head: ['cyan'] },
  });

  let passed = 0;
  for (const s of services) {
    const icon = s.ok ? chalk.green(figures.tick) : chalk.red(figures.cross);
    table.push([s.name, `${icon} ${s.ok ? 'healthy' : 'failed'}`, s.time]);
    if (s.ok) passed++;
  }

  console.log(table.toString());
  console.log(boxen(
    `${passed}/${services.length} services deployed successfully`,
    { padding: 1, borderStyle: 'round', borderColor: passed === services.length ? 'green' : 'red' }
  ));
}
```

This outputs a clean table with colored status icons per row, followed by a summary box whose border color reflects overall success or failure. Users get the full picture in under a second of scanning.

## Graceful Fallbacks for Dumb Terminals

Not every environment supports colors or Unicode. CI logs, piped output, and legacy terminals all need consideration.

**Detect capabilities before styling:**

```js
import { supportsColor } from 'chalk';

const useColor = supportsColor && !process.env.NO_COLOR;
const useFancy = process.stdout.isTTY;
```

When `stdout` isn't a TTY (piped to a file or another process), skip boxes and tables entirely and emit plain, parseable text. When `NO_COLOR` is set (an emerging standard), strip ANSI codes. `figures` handles its own Unicode detection, so you don't need to guard those symbols manually.

A solid pattern is to build a tiny formatter layer:

```js
const format = {
  box: useFancy ? (text, opts) => boxen(text, opts) : (text) => `--- ${text} ---`,
  table: useFancy ? (data) => renderTable(data) : (data) => data.map(r => r.join('\t')).join('\n'),
};
```

This keeps your core logic clean while ensuring output works everywhere from a modern iTerm2 session to a Jenkins build log.

## Wrapping Up

Beautiful CLI output isn't vanity — it's usability. `boxen` gives you visual containers for important messages. `figures` provides reliable symbols across every terminal. `cli-table3` turns structured data into scannable tables. Together with `chalk` for color, they form a lightweight toolkit that makes any Node.js CLI feel production-grade.

Install all three, build a small formatting utility around them, and every tool you ship will look like it was made by someone who cares about the developer experience — because it was.
