# json-diff — Gumroad Listing

## Product Name
json-diff CLI — Beautiful Structural JSON Diffs

## Tagline
Compare JSON files with color-coded structural diffs, JSON Patch (RFC 6902) output, and CI-friendly exit codes.

## Description

**@chengyixu/json-diff** is a powerful CLI tool that compares JSON files and produces human-readable structural diffs with color-coded output.

### Why json-diff?

Every developer works with JSON -- package.json, API responses, configs, database exports. Regular `diff` shows line-by-line text differences, but JSON is structural. You need a **structural** diff that understands nesting, arrays, and types.

### Features:

- **Color-coded output** -- green=added, red=removed, yellow=changed
- **Deep nested diffs** with path notation (`data.users[0].name`)
- **JSON Patch (RFC 6902)** output for programmatic use
- **Unified diff** output (like `git diff`)
- **Ignore specific paths** -- skip volatile fields like timestamps
- **Sort keys** before comparing to ignore key ordering
- **Changes-only mode** -- no headers or summary, just the diff
- **JSONL support** -- compare newline-delimited JSON line by line
- **CI-friendly** -- exit code 0=identical, 1=different
- **Stdin support** -- pipe JSON from `curl` or other commands
- **Streaming parser** for handling large files efficiently
- **Programmatic API** -- import into your own Node.js tools

### Output Formats:

| Format | Flag | Use Case |
|--------|------|----------|
| Pretty | `--format pretty` | Human-readable terminal output |
| JSON | `--format json` | Programmatic processing |
| Compact | `--format compact` | Quick scanning |
| Patch | `--format patch` | RFC 6902 JSON Patch documents |
| Unified | `--format unified` | Git-style line diffs |

### Use cases:

- Compare config files across environments
- Validate API response changes between versions
- Review database schema migrations
- Audit package.json changes
- CI/CD pipeline assertions
- Compare REST API responses from different endpoints

### Install:

```bash
npm install -g @chengyixu/json-diff
```

Or use without installing:

```bash
npx @chengyixu/json-diff old.json new.json
```

### Usage:

```bash
# Basic comparison
jsondiff old.json new.json

# JSON Patch output (RFC 6902)
jsondiff old.json new.json --format patch

# Unified diff (git-style)
jsondiff old.json new.json --format unified

# Ignore timestamps
jsondiff a.json b.json --ignore "$.timestamp" "$.meta.updatedAt"

# Sort keys before comparing
jsondiff a.json b.json --sort-keys

# CI pipeline check
jsondiff expected.json actual.json --quiet && echo "PASS" || echo "FAIL"

# Compare API responses
curl api1.example.com | jsondiff - <(curl api2.example.com)

# JSONL files
jsondiff events1.jsonl events2.jsonl --jsonl
```

## Price
Free (pay what you want)

## Category
Developer Tools

## Tags
json, diff, compare, cli, developer-tools, json-patch, rfc6902, unified-diff, jsonl, terminal, nodejs

## URL
https://www.npmjs.com/package/@chengyixu/json-diff
