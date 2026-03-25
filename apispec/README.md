# apispec-cli

Generate OpenAPI 3.0 specs from Express, Fastify, and Koa route files. Scan your codebase, validate specs, diff versions, serve Swagger UI, and generate route stubs.

## Install

```bash
npm install -g apispec-cli
```

## Commands

### `apispec scan <dir>` — Scan routes and generate OpenAPI spec

```bash
# Scan Express/Fastify/Koa routes and output YAML
apispec scan ./src/routes/

# Output JSON to file
apispec scan ./src/routes/ -f json -o api-spec.json

# Custom title and server URL
apispec scan ./src/routes/ -t "My API" -s https://api.example.com --verbose
```

**Features:**
- Auto-detects Express, Fastify, and Koa route patterns
- Extracts HTTP methods, paths, middleware, and path/query parameters
- Infers request body schemas from TypeScript interfaces
- Detects auth middleware and adds security schemes
- Reads JSDoc comments for descriptions and tags

### `apispec validate <spec>` — Validate an OpenAPI spec

```bash
apispec validate api-spec.yaml
apispec validate api-spec.json --strict  # treat warnings as errors
```

Checks for:
- Required fields (openapi, info, paths)
- Valid HTTP methods and status codes
- Path parameter consistency
- Broken `$ref` references
- Missing descriptions, operationIds, tags

### `apispec diff <old> <new>` — Compare two specs

```bash
apispec diff v1.yaml v2.yaml
apispec diff v1.yaml v2.yaml --breaking-only
```

Detects:
- Added/removed endpoints and methods
- Changed parameters (type, required)
- Request body changes
- Response schema changes
- Breaking vs. non-breaking changes

### `apispec serve <spec>` — Serve Swagger UI

```bash
apispec serve api-spec.yaml
apispec serve api-spec.yaml -p 9090
```

Opens Swagger UI in your browser at `http://localhost:8080/api-docs`.

### `apispec generate <spec>` — Generate route stubs

```bash
# Express stubs (default)
apispec generate api-spec.yaml -o routes.ts

# Fastify stubs
apispec generate api-spec.yaml -f fastify -o routes.ts

# Koa stubs
apispec generate api-spec.yaml -f koa
```

## Supported Route Patterns

**Express:**
```ts
router.get('/users', handler)
router.post('/users', authMiddleware, handler)
app.put('/users/:id', handler)
router.route('/users').get(handler).post(handler)
```

**Fastify:**
```ts
fastify.get('/users', opts, handler)
fastify.route({ method: 'GET', url: '/users', handler })
```

**Koa:**
```ts
router.get('/users', handler)
router.prefix('/api')
```

## TypeScript Type Inference

apispec reads TypeScript interfaces and maps them to request body schemas:

```ts
interface CreateUserBody {
  name: string;
  email: string;
  age?: number;
}

router.post('/users', async (req, res) => {
  const body = req.body as CreateUserBody;
  // ...
});
```

Generates:
```yaml
requestBody:
  content:
    application/json:
      schema:
        type: object
        properties:
          name: { type: string }
          email: { type: string }
          age: { type: number }
        required: [name, email]
```

## License

MIT
