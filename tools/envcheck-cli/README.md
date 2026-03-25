# envcheck-cli

> Validate required environment variables before your app starts. Zero dependencies.

[![npm version](https://img.shields.io/npm/v/envcheck-cli.svg)](https://www.npmjs.com/package/envcheck-cli)
[![license](https://img.shields.io/npm/l/envcheck-cli.svg)](LICENSE)

---

## Install

```bash
npm install --save-dev envcheck-cli
# or globally
npm install -g envcheck-cli
```

---

## Usage

### Basic — require specific vars

```bash
envcheck --require DATABASE_URL,JWT_SECRET,PORT
```

### Load from .env.example

Ensure every variable defined in your `.env.example` is present in the current environment:

```bash
envcheck --file .env.example
```

### Type validation

```bash
# URL (http/https)
envcheck --require DATABASE_URL --type url

# Number with range
envcheck --require PORT --type number --min 1024 --max 65535

# Email address
envcheck --require ADMIN_EMAIL --type email

# Boolean (true/false/1/0/yes/no/on/off)
envcheck --require FEATURE_FLAG --type boolean

# Valid JSON string
envcheck --require CONFIG_JSON --type json
```

### Allowed values (enum)

```bash
envcheck --require NODE_ENV --values "development,staging,production"
```

### Prefix — validate all vars with a prefix

```bash
envcheck --prefix AWS_
```

### Machine-readable JSON output (CI/CD)

```bash
envcheck --require DATABASE_URL,JWT_SECRET --output json
```

Output:
```json
{
  "passed": 1,
  "failed": 1,
  "total": 2,
  "elapsed_ms": 2,
  "ok": false,
  "results": [
    { "name": "DATABASE_URL", "status": "pass", "errors": [] },
    { "name": "JWT_SECRET",   "status": "fail", "errors": ["JWT_SECRET is required but not set"] }
  ]
}
```

---

## npm scripts integration

Add to your `package.json` to gate startup:

```json
{
  "scripts": {
    "prestart": "envcheck --require DATABASE_URL,JWT_SECRET,REDIS_URL",
    "prestart:prod": "envcheck --file .env.example",
    "predeploy": "envcheck --require DATABASE_URL,PORT --type number --min 1 --max 65535 --output json"
  }
}
```

The `prestart` hook runs automatically before `npm start`. If any variable is missing, the process exits with code `1` and your app never starts.

---

## Exit codes

| Code | Meaning |
|------|---------|
| `0`  | All checks passed |
| `1`  | One or more checks failed (or usage error) |

---

## Supported types

| Type      | Validates |
|-----------|-----------|
| `string`  | Default — non-empty, optional `--min`/`--max` length |
| `url`     | Must be a valid `http://` or `https://` URL |
| `number`  | Must parse as a finite number; optional `--min`/`--max` |
| `email`   | Must match `user@domain.tld` pattern |
| `boolean` | Must be `true`, `false`, `1`, `0`, `yes`, `no`, `on`, or `off` |
| `json`    | Must be valid JSON (`JSON.parse` passes) |

---

## Why envcheck-cli?

- **Zero dependencies** — pure Node.js built-ins only
- **Fast** — runs in < 5 ms, no startup overhead
- **12-Factor app friendly** — enforce config-from-environment discipline
- **CI-ready** — `--output json` for structured pipeline output
- **Composable** — combine `--require`, `--file`, and `--prefix` in one call

---

## License

MIT © Wilson Xu
