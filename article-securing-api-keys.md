# Securing API Keys in Node.js: The Complete Guide

API keys are the skeleton keys of modern software. A single leaked Stripe key can drain your entire account balance in minutes. A leaked AWS access key has cost companies hundreds of thousands of dollars in rogue mining instances before they noticed. And yet, developers continue to hardcode credentials directly in source code — a practice that has persisted for decades despite being trivially detectable by automated scanning.

This guide covers the complete lifecycle of API key security in Node.js: proper storage, injection at runtime, secrets management with enterprise tools, and key rotation strategies. It is opinionated. There is a right way to do this.

---

## The Problem: Where Keys Actually Leak

Before building defenses, understand the attack surfaces:

1. **Committed to git** — the most common source. Git history is forever, and forks/clones spread it instantly.
2. **Logged** — `console.log(process.env)` or logging the full `req.headers` object.
3. **Exposed in error messages** — stack traces that include environment variables.
4. **In client-side bundles** — accidentally bundling server-side env vars into React/Vue apps.
5. **In Docker images** — build-time ARGs that get baked into image layers.
6. **In CI/CD logs** — verbose output printing secrets.
7. **Process inspection** — `ps aux` on a compromised server showing command-line arguments.

---

## Level 1: Environment Variables Done Right

The minimum viable approach: never hardcode secrets in source code. Always load from the environment.

### What NOT to do

```javascript
// NEVER DO THIS
const stripe = require('stripe')('sk_live_your_actual_key_here');
const openai = new OpenAI({ apiKey: 'sk-proj-xxxxxxxx' });

// ALSO WRONG: checked into repo
// config/production.json
{
  "stripe": {
    "secretKey": "sk_live_your_actual_key_here"
  }
}
```

### The Right Way: dotenv for Local Development Only

```javascript
// config/env.js — centralized environment configuration
const path = require('path');

// Load .env ONLY in development — never in production
if (process.env.NODE_ENV !== 'production') {
  require('dotenv').config({ path: path.resolve(process.cwd(), '.env') });
}

// Validate all required variables at startup
const required = [
  'STRIPE_SECRET_KEY',
  'OPENAI_API_KEY',
  'DATABASE_URL',
  'JWT_SECRET',
  'REDIS_URL',
];

const missing = required.filter(key => !process.env[key]);
if (missing.length > 0) {
  console.error(`Missing required environment variables: ${missing.join(', ')}`);
  process.exit(1); // fail fast — don't start with incomplete config
}

module.exports = {
  stripe: {
    secretKey: process.env.STRIPE_SECRET_KEY,
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
    publishableKey: process.env.STRIPE_PUBLISHABLE_KEY,
  },
  openai: {
    apiKey: process.env.OPENAI_API_KEY,
  },
  database: {
    url: process.env.DATABASE_URL,
  },
  jwt: {
    secret: process.env.JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN || '15m',
  },
  redis: {
    url: process.env.REDIS_URL,
  },
};
```

```bash
# .env — local development ONLY, never committed
STRIPE_SECRET_KEY=sk_test_...
OPENAI_API_KEY=sk-proj-...
DATABASE_URL=postgresql://localhost/myapp_dev
JWT_SECRET=dev-only-secret-change-in-production
REDIS_URL=redis://localhost:6379
```

```bash
# .gitignore — ALWAYS include these
.env
.env.local
.env.development.local
.env.test.local
.env.production.local
*.key
*.pem
secrets/
```

### .env.example — The Safe Alternative to Committed Credentials

```bash
# .env.example — committed to repo, shows structure without values
STRIPE_SECRET_KEY=sk_test_YOUR_KEY_HERE
OPENAI_API_KEY=sk-proj-YOUR_KEY_HERE
DATABASE_URL=postgresql://user:password@localhost/dbname
JWT_SECRET=generate-with-openssl-rand-hex-32
REDIS_URL=redis://localhost:6379
```

This pattern lets new developers know what variables are needed without exposing actual values.

---

## Level 2: Preventing Accidental Leaks

### Scan for Hardcoded Secrets Before Commit

```bash
# Install pre-commit hook with gitleaks
brew install gitleaks

# .git/hooks/pre-commit
#!/bin/sh
gitleaks protect --staged --redact
if [ $? -ne 0 ]; then
  echo "Secret detected — commit blocked. Check gitleaks output above."
  exit 1
fi
```

Or use the more comprehensive `truffleHog`:

```bash
npm install -g trufflehog
trufflehog git file://. --since-commit HEAD --only-verified
```

Integrate into CI so secrets in PRs are caught before merge:

```yaml
# .github/workflows/secret-scan.yml
name: Secret Scan
on: [push, pull_request]

jobs:
  gitleaks:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0  # full history for deep scan
      - uses: gitleaks/gitleaks-action@v2
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
```

### Prevent Logging Secrets

```javascript
// logger.js — redact sensitive fields before logging
const pino = require('pino');

const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers["x-api-key"]',
      'req.body.password',
      'req.body.creditCard',
      'req.body.ssn',
      'config.stripe.secretKey',
      'config.openai.apiKey',
    ],
    censor: '[REDACTED]',
  },
});

module.exports = logger;
```

```javascript
// DANGEROUS: logs full env object — never do this
console.log('Starting with config:', process.env);

// SAFE: log only non-sensitive config
const safeConfig = {
  nodeEnv: process.env.NODE_ENV,
  port: process.env.PORT,
  hasStripeKey: !!process.env.STRIPE_SECRET_KEY,
  hasOpenAiKey: !!process.env.OPENAI_API_KEY,
};
logger.info({ config: safeConfig }, 'Application starting');
```

### Prevent Client-Side Exposure in Next.js/React Apps

```javascript
// next.config.js — ONLY expose explicitly safe variables to the browser
module.exports = {
  env: {
    // These are safe to expose client-side (publishable/public keys)
    NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: process.env.STRIPE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_POSTHOG_KEY: process.env.POSTHOG_KEY,
  },
  // NEVER do this:
  // env: { STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY }
};
```

Any variable prefixed with `NEXT_PUBLIC_` is bundled into the client JavaScript and visible to all users. Secret keys must live exclusively in server-side code (`/api` routes, `getServerSideProps`).

---

## Level 3: AWS Secrets Manager

For production applications, environment variables are insufficient. They are stored in process memory, accessible to anyone who can read the process environment, and require a deployment to rotate. AWS Secrets Manager solves all three problems.

### Setup and Basic Usage

```bash
# Store a secret
aws secretsmanager create-secret \
  --name "myapp/production/stripe" \
  --secret-string '{"secretKey":"sk_live_...","webhookSecret":"whsec_..."}'

# Update a secret (rotation)
aws secretsmanager put-secret-value \
  --secret-id "myapp/production/stripe" \
  --secret-string '{"secretKey":"sk_live_new_key","webhookSecret":"whsec_..."}'
```

```javascript
// secrets.js — fetch secrets from AWS Secrets Manager at startup
const { SecretsManagerClient, GetSecretValueCommand } = require('@aws-sdk/client-secrets-manager');

const client = new SecretsManagerClient({ region: process.env.AWS_REGION || 'us-east-1' });

const secretCache = new Map();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

async function getSecret(secretName) {
  const cached = secretCache.get(secretName);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL) {
    return cached.value;
  }

  const command = new GetSecretValueCommand({ SecretId: secretName });
  const response = await client.send(command);

  const value = response.SecretString
    ? JSON.parse(response.SecretString)
    : Buffer.from(response.SecretBinary, 'base64').toString();

  secretCache.set(secretName, { value, fetchedAt: Date.now() });
  return value;
}

// Preload all secrets at startup to fail fast
async function loadSecrets() {
  const [stripeSecrets, openaiSecrets, dbSecrets] = await Promise.all([
    getSecret('myapp/production/stripe'),
    getSecret('myapp/production/openai'),
    getSecret('myapp/production/database'),
  ]);

  return {
    stripe: stripeSecrets,
    openai: openaiSecrets,
    database: dbSecrets,
  };
}

module.exports = { getSecret, loadSecrets };
```

```javascript
// server.js — initialize with secrets before accepting traffic
const { loadSecrets } = require('./secrets');

async function start() {
  const secrets = await loadSecrets();

  const stripe = require('stripe')(secrets.stripe.secretKey);
  const openai = new OpenAI({ apiKey: secrets.openai.apiKey });

  // Initialize app with injected secrets
  const app = createApp({ stripe, openai, dbUrl: secrets.database.url });

  app.listen(process.env.PORT || 3000, () => {
    console.log(`Server listening on port ${process.env.PORT || 3000}`);
  });
}

start().catch(err => {
  console.error('Failed to start:', err);
  process.exit(1);
});
```

The IAM role attached to your EC2/ECS/Lambda instance should have a minimal policy:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "secretsmanager:GetSecretValue",
        "secretsmanager:DescribeSecret"
      ],
      "Resource": "arn:aws:secretsmanager:us-east-1:123456789:secret:myapp/production/*"
    }
  ]
}
```

---

## Level 4: HashiCorp Vault

For teams that need fine-grained audit logs, dynamic secrets, and multi-cloud support, HashiCorp Vault is the gold standard.

### Dynamic Secrets — The Most Powerful Feature

Unlike static secrets that you create once and rotate manually, Vault can generate short-lived, automatically expiring credentials. If one is leaked, it expires in hours, not years.

```javascript
// vault.js — dynamic database credentials
const vault = require('node-vault');

const client = vault({
  apiVersion: 'v1',
  endpoint: process.env.VAULT_ADDR,
  token: process.env.VAULT_TOKEN, // or use AppRole auth
});

async function getDatabaseCredentials() {
  // Vault generates a unique username/password with a 1-hour TTL
  const response = await client.read('database/creds/myapp-readonly');
  return {
    username: response.data.username,
    password: response.data.password,
    leaseDuration: response.lease_duration, // seconds until expiry
  };
}

// Lease renewal — renew before expiry to stay connected
async function renewLease(leaseId, increment = 3600) {
  await client.write('sys/leases/renew', {
    lease_id: leaseId,
    increment,
  });
}
```

### AppRole Authentication (Service-to-Vault Auth)

Never store a Vault root token in your application. Use AppRole:

```javascript
// vault-auth.js — authenticate with AppRole
const vault = require('node-vault');

const unauthenticatedClient = vault({
  apiVersion: 'v1',
  endpoint: process.env.VAULT_ADDR,
});

async function authenticate() {
  // role_id is semi-public; secret_id is the actual secret (fetched from
  // CI/CD at deploy time, not stored in code or env)
  const response = await unauthenticatedClient.approleLogin({
    role_id: process.env.VAULT_ROLE_ID,
    secret_id: process.env.VAULT_SECRET_ID,
  });

  return vault({
    apiVersion: 'v1',
    endpoint: process.env.VAULT_ADDR,
    token: response.auth.client_token,
  });
}

let vaultClient = null;

async function getVaultClient() {
  if (!vaultClient) {
    vaultClient = await authenticate();
  }
  return vaultClient;
}

module.exports = { getVaultClient };
```

---

## Level 5: Key Rotation Strategies

Rotation is the discipline of regularly replacing credentials with new ones. Even if a key is never leaked, rotation limits the blast radius if it ever was.

### Manual Rotation Pattern

```javascript
// rotation/stripe-rotate.js — script for manual rotation
const { SecretsManagerClient, PutSecretValueCommand, GetSecretValueCommand } = require('@aws-sdk/client-secrets-manager');
const Stripe = require('stripe');

const client = new SecretsManagerClient({ region: 'us-east-1' });

async function rotateStripeKey() {
  // 1. Fetch current secret
  const { SecretString } = await client.send(new GetSecretValueCommand({
    SecretId: 'myapp/production/stripe',
  }));
  const current = JSON.parse(SecretString);

  // 2. Create new restricted key via Stripe API
  const stripe = new Stripe(current.secretKey);
  const newKey = await stripe.apiKeys.create({
    type: 'restricted',
    description: `Automated rotation ${new Date().toISOString()}`,
    // permissions scoped to what the app actually needs
  });

  // 3. Test the new key works before storing
  const testStripe = new Stripe(newKey.secret);
  await testStripe.customers.list({ limit: 1 });

  // 4. Store new key (old key still active until we delete it)
  await client.send(new PutSecretValueCommand({
    SecretId: 'myapp/production/stripe',
    SecretString: JSON.stringify({
      ...current,
      secretKey: newKey.secret,
      previousKey: current.secretKey, // keep temporarily for rollback
      rotatedAt: new Date().toISOString(),
    }),
  }));

  // 5. Signal application to reload secrets (restart, ECS task refresh, etc.)
  // (your deployment mechanism here)

  // 6. After confirming new key is live, delete old key
  // await stripe.apiKeys.del(current.keyId);

  console.log(`Stripe key rotated successfully. New key ID: ${newKey.id}`);
}
```

### Automatic Rotation with AWS Secrets Manager

```python
# lambda/rotate-secret.py — Lambda function triggered by Secrets Manager rotation
# This is Python because AWS Lambda rotation is typically Python/boto3
import boto3
import json
import os

def lambda_handler(event, context):
    secret_id = event['SecretId']
    token = event['ClientRequestToken']
    step = event['Step']

    client = boto3.client('secretsmanager')

    if step == 'createSecret':
        # Generate new credentials
        create_new_version(client, secret_id, token)
    elif step == 'testSecret':
        # Verify new credentials work
        test_secret(client, secret_id, token)
    elif step == 'finishSecret':
        # Mark new version as current
        finish_rotation(client, secret_id, token)
```

Configure via AWS console or Terraform:

```hcl
# terraform/secrets.tf
resource "aws_secretsmanager_secret" "stripe" {
  name = "myapp/production/stripe"

  rotation_rules {
    automatically_after_days = 30
  }

  rotation_lambda_arn = aws_lambda_function.secret_rotator.arn
}
```

### Zero-Downtime Rotation in Running Node.js Services

The challenge with rotation is that you cannot restart all instances simultaneously. The solution is a brief overlap period where both old and new keys are valid:

```javascript
// secretsRefresher.js — poll for secret updates without restart
const { getSecret } = require('./secrets');

class SecretsRefresher {
  constructor(secretName, onRefresh, intervalMs = 5 * 60 * 1000) {
    this.secretName = secretName;
    this.onRefresh = onRefresh;
    this.intervalMs = intervalMs;
    this.currentSecret = null;
    this.interval = null;
  }

  async start() {
    this.currentSecret = await getSecret(this.secretName);
    await this.onRefresh(this.currentSecret);

    this.interval = setInterval(async () => {
      try {
        const newSecret = await getSecret(this.secretName);
        // Deep-compare to detect rotation
        if (JSON.stringify(newSecret) !== JSON.stringify(this.currentSecret)) {
          console.log(`Secret ${this.secretName} rotated — refreshing clients`);
          this.currentSecret = newSecret;
          await this.onRefresh(newSecret);
        }
      } catch (err) {
        console.error(`Failed to refresh secret ${this.secretName}:`, err);
        // Continue with current credentials rather than crashing
      }
    }, this.intervalMs);
  }

  stop() {
    if (this.interval) clearInterval(this.interval);
  }
}

// Usage
let stripe;
const stripeRefresher = new SecretsRefresher(
  'myapp/production/stripe',
  async (secrets) => {
    stripe = new Stripe(secrets.secretKey);
    console.log('Stripe client refreshed');
  },
  2 * 60 * 1000, // check every 2 minutes
);

await stripeRefresher.start();
```

---

## Level 6: Scoped and Restricted Keys

Many developers use full-permission API keys when restricted keys would suffice. Principle of least privilege applies to API keys just as it does to IAM policies.

```javascript
// keyValidator.js — validate that loaded keys have expected permissions
async function validateStripeKey(stripeClient) {
  try {
    // A read-only key can list but not create
    await stripeClient.customers.list({ limit: 1 });
    console.log('Stripe key: valid (read access confirmed)');

    // If the application should not have write access, verify it cannot write
    // (only in staging — don't test destructive operations in production)
    if (process.env.NODE_ENV === 'staging') {
      try {
        await stripeClient.customers.create({ email: 'test@test.com' });
        console.warn('WARNING: Stripe key has write access — should be read-only');
      } catch (e) {
        console.log('Stripe key: correctly restricted to read-only');
      }
    }
  } catch (err) {
    console.error('Stripe key validation failed:', err.message);
    throw new Error('Invalid Stripe API key');
  }
}
```

---

## The API Key Security Checklist

```bash
# Check for committed secrets
git log --all --full-history -- .env
git log --all -p | grep -i "api_key\|secret\|password" | head -20

# Scan current codebase
npx gitleaks detect --source . --verbose

# Verify .gitignore
cat .gitignore | grep -E "\.env|\.key|secrets"

# Check what env vars are set (without printing values)
node -e "Object.keys(process.env).filter(k => k.includes('KEY') || k.includes('SECRET')).forEach(k => console.log(k + '=<SET>'))"
```

| Approach | Use Case | Security Level |
|---|---|---|
| `.env` + dotenv | Local development only | Low (not for production) |
| CI/CD environment variables | Staging/production basics | Medium |
| AWS Secrets Manager | Production AWS workloads | High |
| HashiCorp Vault | Multi-cloud, dynamic secrets | Very High |
| Hardware Security Modules | Financial/regulated industries | Maximum |

The hierarchy is clear: `.env` is for local development convenience only. Production workloads should use Secrets Manager or Vault. If your application is on AWS, Secrets Manager with automatic rotation is the right choice for most teams. If you need dynamic secrets, fine-grained access policies, or multi-cloud support, Vault is worth the operational overhead.

There is no acceptable reason to have a production API key checked into a git repository in 2024. The tools to prevent this are free, well-documented, and easy to integrate. The cost of a leak — financial, reputational, legal — is measured in tens or hundreds of thousands of dollars. Invest ten minutes setting up gitleaks pre-commit hooks and dotenv validation today.
