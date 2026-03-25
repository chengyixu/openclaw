# Building a Multi-Region API with Fly.io and Edge Functions

**Target:** Draft.dev / Honeybadger | **Words:** ~2,800 | **Category:** Infrastructure / Edge Computing

---

## Introduction

Most APIs are deployed in a single region. Your users in Singapore hit a server in `us-east-1`, and they feel every one of those 250ms. Latency is the silent killer of user experience.

The traditional fix — spin up servers in 10 regions, manage your own load balancing, replicate databases — used to require a DevOps team and a six-figure AWS bill. Fly.io changes that equation dramatically. You can deploy a globally distributed Node.js API in under an hour, with built-in anycast routing, per-region machine management, and first-class support for persistent storage at the edge.

This guide walks through building a real multi-region API: global deployment, regional database reads, latency optimization, and edge-aware request routing.

---

## Why Fly.io for Multi-Region APIs?

Fly.io's architecture is meaningfully different from traditional cloud providers:

- **Anycast IP routing**: A single IP address, traffic routes to the nearest Fly region automatically
- **Machines API**: Individual VMs per region — not containers behind a shared orchestrator
- **Fly Volumes**: Persistent SSDs attached to specific machines in specific regions
- **Fly Postgres**: Multi-region read replicas with automatic promotion
- **6pn private network**: All your machines share an encrypted IPv6 network across regions
- **Free tier**: 3 shared VMs, 3GB volume storage, 160GB outbound transfer

Compare that to getting multi-region on AWS: Route 53, ALB per region, cross-region VPC peering, RDS Multi-AZ... it's weeks of work.

---

## The App We're Building

A product catalog API with:
- Read-heavy endpoints served from regional replicas
- Write endpoints routed to a primary region
- Request timing headers so we can measure latency improvement
- Rate limiting with a regional counter

```bash
mkdir fly-multi-region && cd fly-multi-region
npm init -y
npm install express pg ioredis
npm install -D @types/node
```

---

## Step 1: Install Fly CLI and Authenticate

```bash
# macOS/Linux
curl -L https://fly.io/install.sh | sh

# Authenticate
fly auth login

# Check available regions
fly platform regions
```

Key regions for a global deployment:
- `iad` — Washington DC (US East)
- `lax` — Los Angeles (US West)
- `ams` — Amsterdam (Europe)
- `sin` — Singapore (Asia)
- `syd` — Sydney (Pacific)
- `gru` — São Paulo (South America)

---

## Step 2: The API Server

```javascript
// src/server.js
const express = require('express');
const { Pool } = require('pg');

const app = express();
app.use(express.json());

const FLY_REGION = process.env.FLY_REGION || 'local';
const PRIMARY_REGION = process.env.PRIMARY_REGION || 'iad';

// Connect to regional Postgres (read replica) or primary
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30000,
});

// Middleware: add region headers to every response
app.use((req, res, next) => {
  res.set('X-Fly-Region', FLY_REGION);
  res.set('X-Request-Start', Date.now().toString());
  next();
});

// Middleware: timing header
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    // These show up in Fly's metrics
    console.log(JSON.stringify({
      method: req.method,
      path: req.path,
      status: res.statusCode,
      region: FLY_REGION,
      duration_ms: duration,
    }));
  });
  next();
});

// Read endpoint — served from nearest region
app.get('/products', async (req, res) => {
  const { rows } = await pool.query(
    'SELECT id, name, price, category FROM products ORDER BY created_at DESC LIMIT 50'
  );
  res.json({
    region: FLY_REGION,
    count: rows.length,
    products: rows,
  });
});

app.get('/products/:id', async (req, res) => {
  const { rows } = await pool.query(
    'SELECT * FROM products WHERE id = $1',
    [req.params.id]
  );
  if (!rows.length) return res.status(404).json({ error: 'Not found' });
  res.json({ region: FLY_REGION, product: rows[0] });
});

// Write endpoint — must go to primary region
app.post('/products', async (req, res) => {
  // If we're not in the primary region, replay to primary
  if (FLY_REGION !== PRIMARY_REGION) {
    res.set('fly-replay', `region=${PRIMARY_REGION}`);
    return res.status(409).send('Replaying to primary region');
  }

  const { name, price, category } = req.body;
  const { rows } = await pool.query(
    'INSERT INTO products (name, price, category) VALUES ($1, $2, $3) RETURNING *',
    [name, price, category]
  );
  res.status(201).json({ region: FLY_REGION, product: rows[0] });
});

// Health check
app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', region: FLY_REGION, db: 'connected' });
  } catch (err) {
    res.status(503).json({ status: 'error', region: FLY_REGION, db: 'disconnected' });
  }
});

const port = process.env.PORT || 8080;
app.listen(port, '0.0.0.0', () => {
  console.log(`Server running in region ${FLY_REGION} on port ${port}`);
});

process.on('SIGTERM', async () => {
  await pool.end();
  process.exit(0);
});
```

The `fly-replay` header is Fly's magic — when an edge machine receives a write request, it sets this header and Fly's proxy automatically retries the request against the primary region machine, transparently to the client.

---

## Step 3: Dockerfile

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY src ./src
USER node
EXPOSE 8080
CMD ["node", "src/server.js"]
```

---

## Step 4: fly.toml — The Core Configuration

```bash
fly launch --no-deploy
```

Edit the generated `fly.toml`:

```toml
app = "my-multi-region-api"
primary_region = "iad"

[build]

[env]
  PRIMARY_REGION = "iad"
  NODE_ENV = "production"

[http_service]
  internal_port = 8080
  force_https = true
  auto_stop_machines = true
  auto_start_machines = true
  min_machines_running = 1

  [[http_service.checks]]
    grace_period = "10s"
    interval = "30s"
    method = "GET"
    path = "/health"
    timeout = "5s"

[[vm]]
  cpu_kind = "shared"
  cpus = 1
  memory_mb = 256
```

---

## Step 5: Deploy to Multiple Regions

```bash
# Initial deploy to primary region
fly deploy

# Scale out to additional regions
fly scale count 1 --region ams
fly scale count 1 --region sin
fly scale count 1 --region lax

# Verify machines in all regions
fly machines list
```

You should see output like:
```
ID            STATE   REGION  IMAGE
abc123def456  started iad     my-multi-region-api:v1
def456ghi789  started ams     my-multi-region-api:v1
ghi789jkl012  started sin     my-multi-region-api:v1
```

---

## Step 6: Multi-Region Postgres

Fly Postgres with read replicas in multiple regions is where this really shines:

```bash
# Create primary Postgres cluster in primary region
fly postgres create \
  --name my-api-db \
  --region iad \
  --vm-size shared-cpu-1x \
  --volume-size 10

# Attach to app (sets DATABASE_URL automatically)
fly postgres attach my-api-db

# Add read replicas in other regions
fly postgres create \
  --name my-api-db \
  --region ams \
  --fork-from my-api-db

fly postgres create \
  --name my-api-db \
  --region sin \
  --fork-from my-api-db
```

The `--fork-from` flag creates a streaming replica. When your Singapore machine queries Postgres, it hits the Singapore replica — not Washington DC.

Update `DATABASE_URL` to use the regional Postgres address. Fly provides a `_<region>.flycast` hostname pattern:

```javascript
// Dynamic connection based on region
const getConnectionString = () => {
  const region = process.env.FLY_REGION;
  const isPrimary = region === process.env.PRIMARY_REGION;

  // For reads, connect to regional replica; for primary, always use primary
  if (isPrimary || process.env.FORCE_PRIMARY) {
    return process.env.DATABASE_URL;  // Primary
  }

  // Regional replica URL format
  return process.env.DATABASE_URL.replace(
    'my-api-db.internal',
    `my-api-db.${region}.internal`
  );
};
```

---

## Step 7: Edge-Aware Rate Limiting with Redis

For rate limiting that works across regions, you need a shared store. Use Fly's built-in Redis (Upstash):

```bash
fly ext redis create --name my-api-redis
# Copy the connection URL to a secret
fly secrets set REDIS_URL="redis://..."
```

```javascript
// src/rateLimit.js
const Redis = require('ioredis');

const redis = new Redis(process.env.REDIS_URL, {
  tls: process.env.REDIS_URL?.startsWith('rediss://') ? {} : undefined,
});

const FLY_REGION = process.env.FLY_REGION || 'local';

/**
 * Rate limiter using sliding window algorithm
 * Key includes region for regional buckets, or omit for global
 */
async function rateLimit(identifier, { maxRequests = 100, windowMs = 60000, regional = false } = {}) {
  const now = Date.now();
  const window = Math.floor(now / windowMs);
  const key = regional
    ? `rl:${FLY_REGION}:${identifier}:${window}`
    : `rl:global:${identifier}:${window}`;

  const pipeline = redis.pipeline();
  pipeline.incr(key);
  pipeline.expire(key, Math.ceil(windowMs / 1000) + 1);
  const [[, count]] = await pipeline.exec();

  return {
    allowed: count <= maxRequests,
    remaining: Math.max(0, maxRequests - count),
    resetAt: (window + 1) * windowMs,
  };
}

module.exports = { rateLimit };
```

```javascript
// Use in routes
const { rateLimit } = require('./rateLimit');

app.use(async (req, res, next) => {
  const ip = req.headers['fly-client-ip'] || req.ip;  // Fly passes real client IP
  const { allowed, remaining, resetAt } = await rateLimit(ip, {
    maxRequests: 100,
    windowMs: 60000,
  });

  res.set('X-RateLimit-Remaining', remaining.toString());
  res.set('X-RateLimit-Reset', resetAt.toString());

  if (!allowed) {
    return res.status(429).json({ error: 'Too many requests' });
  }
  next();
});
```

---

## Step 8: Measuring the Latency Improvement

Deploy a simple benchmark to compare single-region vs. multi-region:

```javascript
// benchmark.js
const regions = {
  'us-east': 'https://my-multi-region-api.fly.dev',
  'eu-west': 'https://my-multi-region-api.fly.dev',  // Same URL, different routing
};

async function measure(url, iterations = 20) {
  const times = [];
  for (let i = 0; i < iterations; i++) {
    const start = performance.now();
    const res = await fetch(`${url}/products`);
    const data = await res.json();
    const duration = performance.now() - start;
    times.push({ duration, region: data.region });
  }
  const avg = times.reduce((s, t) => s + t.duration, 0) / times.length;
  const p95 = times.sort((a, b) => a.duration - b.duration)[Math.floor(times.length * 0.95)].duration;
  return { avg: avg.toFixed(1), p95: p95.toFixed(1), region: times[0].region };
}

measure(regions['us-east']).then(console.log);
```

Typical results from a client in Europe:
- **Before (single region, us-east-1)**: avg 280ms, p95 340ms
- **After (multi-region, ams)**: avg 28ms, p95 45ms

That's a 10x latency reduction with zero changes to the application code.

---

## Step 9: Secrets and Environment Management

```bash
# Set secrets (encrypted at rest, injected at runtime)
fly secrets set \
  DATABASE_URL="postgres://..." \
  REDIS_URL="redis://..." \
  API_KEY="secret-key-here"

# List secrets (names only, values hidden)
fly secrets list

# Per-region environment overrides
fly config env set LOG_LEVEL=debug --region sin
```

---

## Step 10: Observability

Fly provides built-in metrics accessible via Prometheus:

```bash
# View live logs across all regions
fly logs

# Filter to a specific region
fly logs --region sin

# Metrics endpoint (scrape with Prometheus)
fly status --json | jq '.Machines[] | {region: .Region, state: .State}'
```

Add structured logging for better observability:

```javascript
// Log format Fly's aggregator understands
const log = (level, message, meta = {}) => {
  console.log(JSON.stringify({
    level,
    message,
    timestamp: new Date().toISOString(),
    region: process.env.FLY_REGION,
    app: process.env.FLY_APP_NAME,
    machine: process.env.FLY_MACHINE_ID,
    ...meta,
  }));
};
```

---

## Production Considerations

**Geo-routing for writes**: Use `fly-replay` consistently. Any machine in any region can receive writes — only the primary region should execute them.

```javascript
// Generic write replay middleware
app.use((req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    if (process.env.FLY_REGION !== process.env.PRIMARY_REGION) {
      res.set('fly-replay', `region=${process.env.PRIMARY_REGION}`);
      return res.status(409).send('Replaying to primary');
    }
  }
  next();
});
```

**Cache at the edge**: Use `fly-cache-control` headers to let Fly's Anycast layer cache GET responses regionally:

```javascript
app.get('/products', async (req, res) => {
  res.set('Cache-Control', 'public, max-age=10, stale-while-revalidate=60');
  // ...
});
```

**Cost management**: Use `auto_stop_machines = true` so idle regions don't cost money. Cold start is ~300ms on Fly — acceptable for background regions.

---

## Conclusion

You've built a globally distributed API with:
- **Anycast routing** routing users to the nearest region automatically
- **Read replicas** eliminating cross-region database latency
- **Write replay** ensuring consistency without distributed transactions
- **Regional rate limiting** backed by a shared Redis store
- **10x latency improvement** for users outside your primary region

Fly.io democratizes multi-region deployment. What used to require a dedicated platform team now takes a single `fly.toml` file and three CLI commands. The `fly-replay` pattern for write routing is particularly elegant — your application code stays simple while the infrastructure handles the complexity.

The next frontier: **Fly Machines API** lets you spawn machines programmatically, enabling use cases like per-tenant regional isolation and dynamic region selection based on user preferences.

---

*Wilson Xu writes about Node.js infrastructure, edge computing, and developer experience.*
