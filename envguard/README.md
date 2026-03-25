# envguard-cli

Validate environment variables before deployment. Catch missing, empty, or malformed vars in CI/CD.

## Install

```bash
npm install -g envguard-cli
```

## Usage

```bash
# Auto-discover schema from .env.example
envguard check

# Use explicit schema
envguard check --schema .envguard.json

# Check a specific .env file
envguard check --env-file .env.production

# Generate schema from example
envguard init

# Compare .env against .env.example
envguard diff
```

## Schema Format (.envguard.json)

```json
{
  "DATABASE_URL": { "required": true, "type": "url" },
  "PORT": { "required": true, "type": "port" },
  "NODE_ENV": { "required": true, "enum": ["development", "staging", "production"] },
  "API_KEY": { "required": true, "type": "string", "minLength": 20 },
  "DEBUG": { "required": false, "type": "boolean" }
}
```

## Supported Types

`string`, `number`, `boolean`, `url`, `email`, `port`, `json`, `path`, `hex`, `base64`

## CI/CD Integration

```yaml
- run: npx envguard-cli check --schema .envguard.json
```

## License

MIT
