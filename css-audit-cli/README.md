# css-audit-cli

> Zero-dependency CSS auditor for complexity, specificity, duplicates, variables, and color inconsistencies.

[![npm version](https://img.shields.io/npm/v/css-audit-cli.svg)](https://www.npmjs.com/package/css-audit-cli)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

## Install

```bash
npm install -g css-audit-cli
```

## Usage

```bash
# Audit a single file
css-audit styles.css

# Audit multiple files
css-audit main.css components.css utilities.css

# Audit an entire directory (recursive)
css-audit ./src/styles/

# Output as JSON (for CI integration)
css-audit styles.css --json

# Fail CI if score drops below a threshold
css-audit styles.css --min-score 75

# Disable color output
css-audit styles.css --no-color
```

## What It Checks

| Check | Description |
|-------|-------------|
| **Selector specificity** | Average, maximum, and count of high-specificity (ID-based) selectors |
| **!important overuse** | Flags every `!important` declaration and which property it applies to |
| **Duplicate properties** | Detects properties declared more than once within the same rule |
| **CSS variable consistency** | Finds unused `--custom-properties` and variables redefined with different values |
| **Color inconsistency** | Detects the same color expressed as `#fff`, `white`, and `rgb(255,255,255)` simultaneously |
| **Overly long selectors** | Flags selector strings longer than 80 characters |
| **Deep nesting** | Flags selectors with 4 or more descendant levels |
| **File stats** | Size, line count, rule count, @-rule count |

## Quality Score

Each file receives a **score out of 100**:

- **80–100** — Good
- **50–79** — Needs attention
- **0–49**  — Poor

Penalties are applied per issue category (capped to prevent a single issue type from dominating).

## Example Output

```
════════════════════════════════════════════════════════════
  CSS Audit: styles/main.css
════════════════════════════════════════════════════════════

  File Stats
────────────────────────────────────────────────────────────
  File size              4.2 KB
  Lines                  183
  Rules                  42
  @-rules                3
  Avg specificity        12
  Max specificity        110
  ID selectors           2
  !important             5
  CSS variables          8
  Unused vars            1
  Dup properties         2

────────────────────────────────────────────────────────────
  Quality Score:  72 / 100
────────────────────────────────────────────────────────────

  Issues
  [ERROR] 2 high-specificity selectors (score ≥ 100)
  [WARN]  5 !important declarations
  [WARN]  2 duplicate properties in rules
  [WARN]  1 unused CSS variable
  [INFO]  1 deeply-nested selector (4+ levels)

  Color Inconsistencies (same color, different notation)
  #000000 → black, rgb(0, 0, 0)

  Unused CSS Variables
  --unused-theme-color
```

## CI Integration

```yaml
# .github/workflows/css-quality.yml
- name: Audit CSS
  run: npx css-audit-cli ./src --min-score 80
```

## Options

| Flag | Description |
|------|-------------|
| `--json` | Output full results as JSON |
| `--min-score <n>` | Exit with code 1 if any file scores below `n` |
| `--no-color` | Disable ANSI color output |
| `-h, --help` | Show help |

## License

MIT © chengyixu
