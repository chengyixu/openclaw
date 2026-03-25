# api-mock-server-cli

Instantly spin up a mock REST API server from a JSON config file. Zero external dependencies — uses Node.js built-in `http` module only.

## Install

```bash
npm install -g api-mock-server-cli
```

## Usage

```bash
api-mock                          # Start with mock.json in current dir
api-mock --config api.json        # Use custom config file
api-mock --port 4000              # Custom port (default: 3001)
api-mock --delay 200              # Add 200ms latency to all responses
api-mock --no-cors                # Disable CORS headers
```

Both `api-mock` and `mock-server` commands are available.

## Config Format

Create a `mock.json` file:

```json
{
  "routes": [
    { "method": "GET",    "path": "/users",      "response": [{ "id": null, "name": null, "email": null }] },
    { "method": "GET",    "path": "/users/:id",  "response": { "id": null, "name": null, "email": null } },
    { "method": "POST",   "path": "/users",      "status": 201, "response": { "id": null, "name": null } },
    { "method": "DELETE", "path": "/users/:id",  "response": { "deleted": true } }
  ]
}
```

**`null` values are auto-replaced with realistic fake data** based on the field name.

## Auto-Generated Fake Data

| Field name pattern | Generated value |
|---|---|
| `id`, `*_id`, `uuid` | UUID v4 |
| `name`, `fullname` | "Alice Smith" |
| `email` | "alice.smith@example.com" |
| `phone`, `mobile` | "+1-555-123-4567" |
| `createdAt`, `date` | ISO 8601 timestamp |
| `price`, `amount` | Random float |
| `avatar`, `image_url` | Pravatar/Picsum URL |
| `token`, `api_key` | Base64 random string |
| `status` | "active" / "pending" / etc. |
| `role` | "admin" / "user" / etc. |

## Features

- Route params: `/users/:id`, `/posts/:slug`
- CORS enabled by default
- Hot reload when config changes (no restart needed)
- Colored request log with method, path, status, and duration
- Auto-creates example `mock.json` on first run
- `--delay` flag to simulate network latency
- Zero external dependencies

## License

MIT
