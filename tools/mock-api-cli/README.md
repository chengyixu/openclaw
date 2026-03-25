# mock-api-cli

Instantly spin up a mock REST API server from a JSON config. Zero dependencies.

## Install

```bash
npm install -g mock-api-cli
# or use directly
npx mock-api-cli routes.json
```

## Usage

```bash
# Start mock server
mock-api-cli routes.json

# Custom port (default: 3000)
mock-api-cli routes.json --port 8080

# Add simulated latency (ms)
mock-api-cli routes.json --delay 150

# Enable CORS for all origins
mock-api-cli routes.json --cors
```

### Config format (`routes.json`)

```json
{
  "routes": [
    { "method": "GET",  "path": "/items",    "response": [{"id": 1, "name": "Widget"}] },
    { "method": "POST", "path": "/items",    "status": 201, "response": {"id": 2} },
    { "method": "GET",  "path": "/items/:id","response": {"id": 1, "name": "Widget"} }
  ]
}
```

## Features
- Full CRUD — GET, POST, PUT, PATCH, DELETE
- Route params (`:id`, `:slug`)
- Custom HTTP status codes and response headers
- Hot-reload on config file change
- Zero external dependencies
