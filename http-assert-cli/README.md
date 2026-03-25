# http-assert-cli

> Lightweight HTTP endpoint testing from the terminal. Assert status codes, JSON fields, and headers — no dependencies, just Node.js built-ins.

[![npm version](https://img.shields.io/npm/v/http-assert-cli.svg)](https://www.npmjs.com/package/http-assert-cli)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

---

## Why http-assert?

- Zero dependencies — uses Node.js native `fetch` (v18+)
- Fast and scriptable — exit code 0 on pass, 1 on fail (CI-friendly)
- Dot-notation JSON field assertions (`data.user.name=Alice`)
- Header assertions with substring matching
- Colored output with `--verbose` mode
- Works as a lightweight alternative to `curl | jq` pipelines

---

## Install

```bash
npm install -g http-assert-cli
```

---

## Usage

```
http-assert <url> [options]
```

### Options

| Option | Description |
|--------|-------------|
| `--status <code>` | Assert HTTP status code |
| `--json <field=value>` | Assert JSON response field (dot notation supported) |
| `--header <name=value>` | Assert response header contains value |
| `--method <METHOD>` | HTTP method: GET, POST, PUT, DELETE (default: GET) |
| `--body <json>` | Request body (JSON string) |
| `--timeout <ms>` | Request timeout in milliseconds (default: 10000) |
| `--verbose` | Print response headers and body |
| `--no-color` | Disable colored output |
| `-h, --help` | Show help |

---

## Examples

### Basic status check

```bash
http-assert https://httpbin.org/get --status 200
```

```
http-assert → https://httpbin.org/get
  GET | timeout: 10000ms

  PASS status 200 == 200

All assertions passed (1/1 assertions passed)
```

### Assert a JSON field

```bash
http-assert https://httpbin.org/get --status 200 --json "url=https://httpbin.org/get"
```

### Multiple JSON assertions with dot notation

```bash
http-assert https://api.example.com/user/1 \
  --status 200 \
  --json "user.name=Alice" \
  --json "user.active=true"
```

### Assert response headers

```bash
http-assert https://api.example.com/data \
  --header "content-type=application/json"
```

### POST with body

```bash
http-assert https://api.example.com/items \
  --method POST \
  --body '{"name":"widget","qty":5}' \
  --status 201 \
  --json "created=true"
```

### Health check in CI

```bash
http-assert https://myapp.example.com/health --status 200 --json "status=ok"
echo "Health check exit: $?"
```

### Verbose mode

```bash
http-assert https://httpbin.org/json --status 200 --verbose
```

---

## CI / Shell Scripting

`http-assert` exits with code `0` on success and `1` on failure, making it ideal for CI pipelines:

```yaml
# GitHub Actions example
- name: Health check
  run: http-assert https://my-deployed-app.com/health --status 200 --json "status=ok"
```

```bash
#!/bin/bash
# Pre-deploy smoke test
http-assert https://staging.example.com/api/ping --status 200 || exit 1
echo "Staging OK — deploying to production"
```

---

## Requirements

- Node.js >= 18 (uses native `fetch`)
- No npm dependencies

---

## License

MIT
