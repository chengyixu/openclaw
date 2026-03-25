# Production Docker Patterns for Node.js Apps: Multi-Stage Builds, Security, and Health Checks

Docker has become the de facto standard for containerizing Node.js applications, but shipping a production-ready container is a different beast from spinning up a dev environment. Most tutorials show you the basics — `FROM node:18`, `COPY . .`, `CMD node index.js` — and leave you to figure out why your image is 1.2 GB, running as root, and crashing silently in production.

This article covers the patterns that actually matter in production: multi-stage builds that shrink images by 80%, hardened security configurations, robust health checks, secrets management that doesn't leak credentials, and docker-compose setups that cleanly separate development from production workflows.

## Why Most Node.js Dockerfiles Are Wrong

Before diving into solutions, let's diagnose the common starting point:

```dockerfile
FROM node:18
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
EXPOSE 3000
CMD ["node", "server.js"]
```

This Dockerfile has at least five production problems:

1. The base image pulls in the full Node.js image (~1 GB) including build tools you don't need at runtime
2. `npm install` includes devDependencies — linters, test frameworks, TypeScript compilers
3. The process runs as `root` inside the container
4. There's no health check, so orchestrators can't detect a crashed app
5. Build secrets and environment variables are baked into the image layers

Let's fix all of these systematically.

## Multi-Stage Builds: Separate Build from Runtime

Multi-stage builds are the single highest-leverage change you can make to a Node.js Dockerfile. The idea is simple: use one stage to compile and install everything, then copy only the production artifacts into a minimal final image.

```dockerfile
# Stage 1: Builder
FROM node:20-alpine AS builder

WORKDIR /app

# Copy dependency manifests first (layer caching optimization)
COPY package*.json ./
COPY tsconfig.json ./

# Install ALL dependencies including devDeps for building
RUN npm ci

# Copy source and build
COPY src/ ./src/
RUN npm run build

# Prune devDependencies after build
RUN npm ci --omit=dev --ignore-scripts

# Stage 2: Production runtime
FROM node:20-alpine AS production

# Install dumb-init for proper signal handling
RUN apk add --no-cache dumb-init

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodeuser -u 1001 -G nodejs

WORKDIR /app

# Copy only what we need from builder
COPY --from=builder --chown=nodeuser:nodejs /app/dist ./dist
COPY --from=builder --chown=nodeuser:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nodeuser:nodejs /app/package.json ./package.json

USER nodeuser

EXPOSE 3000

# dumb-init handles PID 1 signal forwarding properly
ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/server.js"]
```

The `builder` stage has Node.js 20 Alpine plus TypeScript, ts-node, and all your test tooling. The `production` stage gets only the compiled JavaScript and production node_modules. A TypeScript Express app that weighed 1.1 GB drops to roughly 150 MB with this approach.

Key details:

- `npm ci` instead of `npm install` — reproducible installs from lockfile
- `--omit=dev` strips devDependencies before the copy
- `--chown=nodeuser:nodejs` on `COPY --from` sets ownership in a single layer rather than a separate `chown` command
- `dumb-init` as the entrypoint properly forwards SIGTERM to the Node process (without it, `docker stop` sends SIGTERM to PID 1 which is npm/sh, not your app)

## Non-Root Users: Principle of Least Privilege

Running as root inside a container isn't the same risk as running as root on a host, but it's still a significant attack surface. If your app is compromised through a dependency vulnerability, a root process can modify system files, install binaries, and potentially escape the container via kernel exploits.

The fix is straightforward with Alpine-based images:

```dockerfile
FROM node:20-alpine AS production

# Create system group and user
RUN addgroup -g 1001 -S appgroup && \
    adduser -S appuser -u 1001 -G appgroup -H -s /sbin/nologin

WORKDIR /app

# Set ownership before switching users
COPY --chown=appuser:appgroup . .

# Switch to non-root user
USER appuser

CMD ["node", "server.js"]
```

The flags on `adduser` deserve explanation:
- `-S` creates a system user (no password, no aging information)
- `-H` skips creating a home directory
- `-s /sbin/nologin` prevents interactive login

For Debian-based images (`node:20-slim`), the syntax differs slightly:

```dockerfile
FROM node:20-slim AS production

RUN groupadd --gid 1001 appgroup && \
    useradd --uid 1001 --gid appgroup --system --no-create-home --shell /usr/sbin/nologin appuser

WORKDIR /app
COPY --chown=appuser:appgroup . .
USER appuser
CMD ["node", "server.js"]
```

One gotcha: if your app needs to write to the filesystem (logs, temp files, uploads), you must explicitly grant the non-root user write access to those specific directories:

```dockerfile
RUN mkdir -p /app/logs /app/tmp && \
    chown -R appuser:appgroup /app/logs /app/tmp
```

## Secrets Management: Never Bake Secrets into Images

Build-time secrets are a common mistake. Every environment variable passed with `--build-arg` and every file copied into an intermediate layer persists in the image history, even if you delete it in a later step.

```bash
# This is WRONG — the secret is visible in `docker history`
docker build --build-arg NPM_TOKEN=secret123 .
```

### Option 1: Docker BuildKit Secrets Mount

BuildKit's `--mount=type=secret` provides secrets to a specific `RUN` instruction without storing them in any layer:

```dockerfile
# syntax=docker/dockerfile:1
FROM node:20-alpine AS builder

WORKDIR /app

# Create .npmrc using a secret that never lands in the image
RUN --mount=type=secret,id=npmrc,target=/root/.npmrc \
    npm ci

COPY . .
RUN npm run build
```

Build with:

```bash
docker build \
  --secret id=npmrc,src=$HOME/.npmrc \
  --target production \
  -t myapp:latest .
```

The `.npmrc` file is available during the `RUN` instruction but is never written to any layer.

### Option 2: Runtime Secrets via Environment Variables

For secrets your application needs at runtime (database passwords, API keys), never put them in the Dockerfile or image. Pass them at container startup:

```bash
# Development: pass directly
docker run -e DATABASE_URL="postgres://user:pass@host/db" myapp:latest

# Production: use Docker secrets or your orchestrator's secret store
docker service create \
  --secret source=db_password,target=DATABASE_PASSWORD \
  myapp:latest
```

In your Node.js app, read secrets from files when using Docker Swarm or Kubernetes secrets:

```javascript
// secrets.js — reads from file if available, falls back to env var
const fs = require('fs');

function readSecret(name) {
  const secretPath = `/run/secrets/${name}`;
  try {
    return fs.readFileSync(secretPath, 'utf8').trim();
  } catch {
    return process.env[name.toUpperCase()];
  }
}

module.exports = {
  databaseUrl: readSecret('database_url'),
  jwtSecret: readSecret('jwt_secret'),
  redisUrl: readSecret('redis_url'),
};
```

### Option 3: .dockerignore Is Non-Negotiable

Your `.dockerignore` file should be treated with the same care as `.gitignore`. At minimum:

```
.env
.env.*
.git
.github
node_modules
npm-debug.log*
**/*.test.js
**/*.spec.js
coverage/
.nyc_output/
*.md
Dockerfile*
docker-compose*
```

This prevents accidentally copying `.env` files into your image and reduces build context size.

## Health Checks: Tell Orchestrators Your App Is Ready

Without a health check, Kubernetes and Docker Swarm assume your container is healthy as soon as it starts. Your Node.js server might still be initializing database connections, running migrations, or warming up caches. Traffic sent during this window fails.

### Dockerfile Health Check

```dockerfile
FROM node:20-alpine AS production

# Install wget for health check (curl is larger)
RUN apk add --no-cache wget

WORKDIR /app
COPY --chown=nodeuser:nodejs . .
USER nodeuser

EXPOSE 3000

HEALTHCHECK --interval=30s \
            --timeout=10s \
            --start-period=40s \
            --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3000/health || exit 1

CMD ["node", "server.js"]
```

The parameters matter:
- `--start-period=40s` gives your app time to initialize before health checks begin counting failures
- `--interval=30s` is the check frequency after the start period
- `--retries=3` means three consecutive failures before marking unhealthy
- `--timeout=10s` is the maximum time a single check can take

### The /health Endpoint

Your health endpoint should do real work, not just return 200:

```javascript
// health.js
const { pool } = require('./db');
const { redisClient } = require('./cache');

async function healthCheck(req, res) {
  const checks = {};
  let overallStatus = 'healthy';

  // Check database
  try {
    await pool.query('SELECT 1');
    checks.database = { status: 'healthy' };
  } catch (err) {
    checks.database = { status: 'unhealthy', error: err.message };
    overallStatus = 'unhealthy';
  }

  // Check Redis
  try {
    await redisClient.ping();
    checks.redis = { status: 'healthy' };
  } catch (err) {
    checks.redis = { status: 'unhealthy', error: err.message };
    overallStatus = 'degraded'; // Redis failure = degraded, not down
  }

  // Check memory
  const memUsage = process.memoryUsage();
  const heapUsedPercent = (memUsage.heapUsed / memUsage.heapTotal) * 100;
  if (heapUsedPercent > 90) {
    checks.memory = { status: 'warning', heapUsedPercent: heapUsedPercent.toFixed(1) };
    overallStatus = overallStatus === 'unhealthy' ? 'unhealthy' : 'degraded';
  } else {
    checks.memory = { status: 'healthy', heapUsedPercent: heapUsedPercent.toFixed(1) };
  }

  const statusCode = overallStatus === 'unhealthy' ? 503 : 200;

  res.status(statusCode).json({
    status: overallStatus,
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    checks,
  });
}

module.exports = { healthCheck };
```

Register it early in your Express app, before auth middleware:

```javascript
// server.js
const express = require('express');
const { healthCheck } = require('./health');

const app = express();

// Health check must be unauthenticated and registered first
app.get('/health', healthCheck);

// Auth middleware and other routes below
app.use(authMiddleware);
app.use('/api', apiRouter);
```

## docker-compose: Dev vs Prod Separation

A common mistake is using a single docker-compose file for everything, then fighting with overrides. The cleaner pattern is a base file plus environment-specific overrides:

```yaml
# docker-compose.yml — base configuration shared by all environments
version: '3.9'

services:
  app:
    build:
      context: .
      dockerfile: Dockerfile
    environment:
      - NODE_ENV=production
      - PORT=3000
    ports:
      - "3000:3000"
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
    restart: unless-stopped
    networks:
      - app-network

  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: ${POSTGRES_DB}
      POSTGRES_USER: ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER} -d ${POSTGRES_DB}"]
      interval: 10s
      timeout: 5s
      retries: 5
    networks:
      - app-network

  redis:
    image: redis:7-alpine
    command: redis-server --requirepass ${REDIS_PASSWORD}
    healthcheck:
      test: ["CMD", "redis-cli", "--pass", "${REDIS_PASSWORD}", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5
    networks:
      - app-network

volumes:
  postgres_data:

networks:
  app-network:
    driver: bridge
```

```yaml
# docker-compose.dev.yml — development overrides
version: '3.9'

services:
  app:
    build:
      target: builder  # Use the builder stage for dev tools
    environment:
      - NODE_ENV=development
      - DEBUG=app:*
    volumes:
      # Hot reload: mount source into container
      - ./src:/app/src:delegated
      - ./package.json:/app/package.json:ro
    command: ["node", "--watch", "src/server.js"]  # Node.js 18+ built-in watch
    ports:
      - "3000:3000"
      - "9229:9229"  # Node.js debugger port

  postgres:
    ports:
      - "5432:5432"  # Expose to host for GUI clients like TablePlus

  redis:
    ports:
      - "6379:6379"  # Expose to host for redis-cli debugging
```

```yaml
# docker-compose.prod.yml — production overrides
version: '3.9'

services:
  app:
    image: ${REGISTRY}/myapp:${IMAGE_TAG}
    build:
      target: production
    deploy:
      replicas: 2
      resources:
        limits:
          cpus: '0.50'
          memory: 512M
        reservations:
          cpus: '0.25'
          memory: 256M
      restart_policy:
        condition: on-failure
        delay: 5s
        max_attempts: 3
    secrets:
      - database_url
      - jwt_secret
    environment:
      - DATABASE_URL_FILE=/run/secrets/database_url
      - JWT_SECRET_FILE=/run/secrets/jwt_secret

secrets:
  database_url:
    external: true
  jwt_secret:
    external: true
```

Usage:

```bash
# Development
docker compose -f docker-compose.yml -f docker-compose.dev.yml up

# Production
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

## Image Size Optimization

After multi-stage builds, there are additional techniques to trim your images further.

### Use Alpine or Slim Variants

| Base Image | Compressed Size |
|---|---|
| node:20 | ~375 MB |
| node:20-slim | ~75 MB |
| node:20-alpine | ~55 MB |

Alpine uses musl libc instead of glibc, which occasionally causes compatibility issues with native Node.js addons. If you encounter problems, `node:20-slim` (Debian minimal) is a reliable middle ground.

### Minimize Layer Count

Each `RUN`, `COPY`, and `ADD` instruction creates a new layer. Combine related commands:

```dockerfile
# Bad: 4 layers for package installation
RUN apk update
RUN apk add curl wget
RUN rm -rf /var/cache/apk/*
RUN adduser -S appuser -u 1001

# Good: 1 layer
RUN apk add --no-cache curl wget dumb-init && \
    addgroup -g 1001 -S appgroup && \
    adduser -S appuser -u 1001 -G appgroup -H -s /sbin/nologin
```

The `--no-cache` flag on `apk add` skips the package index cache entirely, saving the cleanup step.

### Layer Caching Strategy

Docker rebuilds layers when the content of instructions changes. Put frequently-changing content last:

```dockerfile
# Good order: stable layers first
COPY package*.json ./          # Changes rarely
RUN npm ci                     # Expensive, cached when package.json unchanged
COPY tsconfig.json ./          # Changes rarely
COPY src/ ./src/               # Changes often
RUN npm run build              # Only reruns when src/ changes
```

If you copy `src/` before running `npm ci`, every source change invalidates the npm cache and re-downloads packages.

## Putting It All Together: Production Checklist

A production-ready Node.js Dockerfile combining all patterns:

```dockerfile
# syntax=docker/dockerfile:1
FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json tsconfig*.json ./

# Mount npm credentials as build secret (never stored in layers)
RUN --mount=type=secret,id=npmrc,target=/root/.npmrc \
    npm ci

COPY src/ ./src/
RUN npm run build && npm prune --production

# ─────────────────────────────────────────
FROM node:20-alpine AS production

RUN apk add --no-cache dumb-init wget && \
    addgroup -g 1001 -S nodejs && \
    adduser -S nodeapp -u 1001 -G nodejs -H -s /sbin/nologin

WORKDIR /app

COPY --from=builder --chown=nodeapp:nodejs /app/dist ./dist
COPY --from=builder --chown=nodeapp:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nodeapp:nodejs /app/package.json ./package.json

USER nodeapp

ENV NODE_ENV=production \
    PORT=3000

EXPOSE 3000

HEALTHCHECK --interval=30s \
            --timeout=10s \
            --start-period=40s \
            --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3000/health || exit 1

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/server.js"]
```

Build it:

```bash
docker build \
  --secret id=npmrc,src=$HOME/.npmrc \
  --target production \
  --platform linux/amd64 \
  -t myapp:$(git rev-parse --short HEAD) .
```

## Graceful Shutdown

One final pattern that trips up production deployments: Node.js doesn't handle SIGTERM gracefully by default. When Kubernetes or Docker stops your container, it sends SIGTERM. If your app doesn't catch it and close connections cleanly, in-flight requests get dropped.

```javascript
// shutdown.js
const { pool } = require('./db');
const { redisClient } = require('./cache');

let isShuttingDown = false;

async function gracefulShutdown(server, signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;

  console.log(`Received ${signal}. Starting graceful shutdown...`);

  // Stop accepting new connections
  server.close(async () => {
    console.log('HTTP server closed. Closing data connections...');

    try {
      await pool.end();
      console.log('Database pool closed.');
    } catch (err) {
      console.error('Error closing database pool:', err);
    }

    try {
      await redisClient.quit();
      console.log('Redis connection closed.');
    } catch (err) {
      console.error('Error closing Redis connection:', err);
    }

    console.log('Graceful shutdown complete.');
    process.exit(0);
  });

  // Force exit after 30 seconds if graceful shutdown hangs
  setTimeout(() => {
    console.error('Graceful shutdown timed out. Forcing exit.');
    process.exit(1);
  }, 30000);
}

function registerShutdownHandlers(server) {
  process.on('SIGTERM', () => gracefulShutdown(server, 'SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown(server, 'SIGINT'));
}

module.exports = { registerShutdownHandlers };
```

```javascript
// server.js
const { registerShutdownHandlers } = require('./shutdown');

const server = app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

registerShutdownHandlers(server);
```

This pairs with `dumb-init` in the Dockerfile: dumb-init properly forwards SIGTERM from Docker to your Node process (PID 1 in a container ignores signals by default), and your shutdown handler closes connections before exiting.

## Conclusion

Production Docker for Node.js is more than a working container — it's the combination of patterns that make containers safe, observable, and operationally sound. The five investments that pay the biggest dividends are:

1. **Multi-stage builds** — cut image sizes 70-85%, reduce attack surface
2. **Non-root users** — contain blast radius if a dependency is compromised
3. **BuildKit secrets** — prevent credential leaks in image history
4. **Real health checks** — give orchestrators accurate signal about app readiness
5. **Graceful shutdown** — eliminate dropped requests during deploys

Each pattern is independently valuable, but they compound. A 150 MB image running as a non-root user with no embedded secrets, accurate health reporting, and clean shutdown behavior is a container you can operate with confidence at 3am when something breaks.

The Dockerfiles and compose files in this article are production-tested starting points — adapt the health check thresholds to your SLOs, tune the start-period to your initialization time, and add whatever additional secrets management your infrastructure provides.
