# json-schema-gen-cli

> Generate JSON Schema Draft-07 from sample JSON data — zero dependencies.

[![npm version](https://img.shields.io/npm/v/json-schema-gen-cli.svg)](https://www.npmjs.com/package/json-schema-gen-cli)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

## Features

- Infers JSON Schema Draft-07 from any JSON value
- Detects common string formats: `date`, `date-time`, `email`, `uri`, `ipv4`, `uuid`
- Distinguishes `integer` vs `number`
- Handles nested objects, arrays, and mixed types (`anyOf`)
- Generates `required` arrays automatically (opt-out with `--no-required`)
- Sets `additionalProperties: false` by default (opt-in with `--additional-properties`)
- Zero external dependencies — works with Node.js 12+
- Reads from a file or stdin (pipe-friendly)

## Install

```bash
npm install -g json-schema-gen-cli
```

## Usage

```bash
# Pipe JSON from stdin
echo '{"name":"Alice","age":30,"tags":["dev"]}' | json-schema-gen

# From a file
json-schema-gen data.json

# With options
json-schema-gen data.json --title UserModel --indent 4
```

## Options

| Flag | Default | Description |
|------|---------|-------------|
| `-t, --title <name>` | `GeneratedSchema` | Schema `title` field |
| `--no-required` | — | Omit `required` arrays |
| `--additional-properties` | — | Allow additional properties |
| `--indent <n>` | `2` | JSON output indentation |
| `-h, --help` | — | Show help |

## Example

**Input**

```json
{
  "name": "Alice",
  "age": 30,
  "active": true,
  "tags": ["dev", "js"],
  "address": { "city": "NYC", "zip": "10001" },
  "createdAt": "2024-01-15T10:30:00Z",
  "email": "alice@example.com"
}
```

**Output**

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "GeneratedSchema",
  "type": "object",
  "properties": {
    "name": { "type": "string" },
    "age": { "type": "integer" },
    "active": { "type": "boolean" },
    "tags": { "type": "array", "items": { "type": "string" } },
    "address": {
      "type": "object",
      "properties": {
        "city": { "type": "string" },
        "zip": { "type": "string" }
      },
      "required": ["city", "zip"],
      "additionalProperties": false
    },
    "createdAt": { "type": "string", "format": "date-time" },
    "email": { "type": "string", "format": "email" }
  },
  "required": ["name", "age", "active", "tags", "address", "createdAt", "email"],
  "additionalProperties": false
}
```

## Use Cases

- Bootstrap OpenAPI schemas from real API responses
- Validate configuration files
- Document data structures
- Generate TypeScript interfaces via tools like `json-schema-to-typescript`

## Programmatic API

```js
const { inferSchema } = require('json-schema-gen-cli');
// Note: require the index directly if using as a library
```

Or simply `require('./index')` and call `inferSchema(value, options)`.

## License

MIT
