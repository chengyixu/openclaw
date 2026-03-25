# deadlink-checker-cli

> Find broken links in websites or markdown files. Fast, concurrent, zero-dependency dead link detector.

[![npm version](https://img.shields.io/npm/v/deadlink-checker-cli.svg)](https://www.npmjs.com/package/deadlink-checker-cli)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

## Features

- **Markdown mode** — extract and check all `[text](url)`, `<url>`, and reference-style links from `.md` files
- **Website mode** — crawl an entire site (same-origin), discover and verify every link
- **Fast** — concurrency limit of 5 parallel requests, configurable
- **Smart HEAD requests** — falls back to GET with `Range: bytes=0-0` on `405 Method Not Allowed`
- **Progress bar** — live dot-style progress with instant broken link output
- **CI-friendly** — exits with code `1` if any broken links are found, `0` if all OK
- **Zero dependencies** — built entirely on Node.js built-ins (`https`, `http`, `fs`, `url`)

## Installation

```bash
npm install -g deadlink-checker-cli
```

Or use without installing:

```bash
npx deadlink-checker-cli https://example.com
```

## Usage

```
deadlink <url|file.md> [options]
```

### Check a markdown file

```bash
deadlink ./README.md
deadlink ./docs/guide.md --verbose
```

### Crawl a website

```bash
deadlink https://example.com
deadlink https://docs.myproject.com --verbose
```

### Options

| Flag | Description |
|------|-------------|
| `--verbose, -v` | Show all links including OK ones |
| `--no-color` | Disable colored output |
| `--help, -h` | Show help |

## Example Output

```
deadlink-checker-cli — Markdown mode: /path/to/README.md

Found 12 unique link(s). Checking with concurrency=5...

  ✗ [404    ] https://example.com/old-page — HTTP 404
  ✗ [TIMEOUT] https://slow-server.io/api   — Request timed out

[████████████████████████████████████████] 100%  12/12

─── Results ───────────────────────────────────────────────
  Checked : 12
  OK      : 10
  Broken  : 2

Broken links:
  ✗ [404    ] https://example.com/old-page
         Reason: HTTP 404
  ✗ [TIMEOUT] https://slow-server.io/api
         Reason: Request timed out
```

## Use in CI

Add to your CI pipeline to catch broken documentation links before they ship:

```yaml
# GitHub Actions example
- name: Check for broken links
  run: npx deadlink-checker-cli ./README.md
```

The tool exits with code `1` if broken links are found, making it easy to fail CI builds.

## How It Works

**Markdown mode:**
1. Reads the `.md` file
2. Extracts all `[text](url)` links, bare `<url>` links, and reference-style `[ref]: url` definitions
3. Filters to HTTP/HTTPS only (skips anchors, relative paths, mailto, etc.)
4. Checks each link concurrently (5 at a time) with a HEAD request
5. Falls back to GET on `405 Method Not Allowed`

**Website mode:**
1. Fetches the start URL
2. Extracts all `href` attributes from the HTML
3. Queues same-origin pages for crawling
4. Records all links (internal + external) for checking
5. Checks all discovered links with the same concurrent HEAD strategy

## License

MIT © [chengyixu](https://github.com/chengyixu)
