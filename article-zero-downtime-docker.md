# Zero-Downtime Deployments with Docker and GitHub Actions

Modern applications cannot afford downtime. Whether you're running an e-commerce platform processing thousands of orders or a SaaS product with global users, every minute of downtime translates to lost revenue and eroded trust. In this guide, we'll build a complete zero-downtime deployment pipeline using Docker and GitHub Actions, covering blue-green deployments, health checks, automated rollback strategies, and production-grade CI/CD configuration.

By the end of this article, you'll have a battle-tested deployment system that can ship code continuously without your users ever noticing.

---

## What "Zero-Downtime" Actually Means

Zero-downtime deployment means new code goes live without users experiencing errors, connection resets, or blank pages. It's not just about uptime — it's about seamless transitions. The key challenge is that during a deployment, both old and new code must be able to handle requests simultaneously for a brief period.

There are three main strategies:

1. **Rolling deployments** — Gradually replace old instances with new ones
2. **Blue-green deployments** — Run two identical environments, switch traffic instantly
3. **Canary releases** — Route a percentage of traffic to the new version first

We'll focus on blue-green deployments because they offer the cleanest rollback story and work exceptionally well with Docker.

---

## The Blue-Green Architecture

In a blue-green setup, you maintain two production environments:

- **Blue**: The currently live environment serving all traffic
- **Green**: The new version being deployed and validated

Once green passes health checks, you flip the load balancer. If anything goes wrong, flipping back takes seconds.

```
                    ┌─────────────┐
                    │  Load       │
   Users ──────────►│  Balancer   │
                    │  (Nginx)    │
                    └──────┬──────┘
                           │
              ┌────────────┴────────────┐
              │                         │
         ┌────▼────┐               ┌────▼────┐
         │  Blue   │               │  Green  │
         │ (live)  │               │ (new)   │
         │ :3000   │               │ :3001   │
         └─────────┘               └─────────┘
```

---

## Project Structure

Let's build this out. Here's our project layout:

```
myapp/
├── .github/
│   └── workflows/
│       └── deploy.yml
├── docker/
│   ├── nginx.conf
│   └── health-check.sh
├── src/
│   └── index.js
├── Dockerfile
├── docker-compose.blue.yml
├── docker-compose.green.yml
└── deploy.sh
```

---

## The Dockerfile

A production-ready Dockerfile uses multi-stage builds to keep images small and secure:

```dockerfile
# Stage 1: Build
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files first for better layer caching
COPY package*.json ./
RUN npm ci --only=production

COPY . .

# If you have a build step (TypeScript, Webpack, etc.)
RUN npm run build 2>/dev/null || true

# Stage 2: Production image
FROM node:20-alpine AS production

# Security: run as non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodeuser -u 1001

WORKDIR /app

# Copy only what we need from builder
COPY --from=builder --chown=nodeuser:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nodeuser:nodejs /app/dist ./dist
COPY --from=builder --chown=nodeuser:nodejs /app/package.json ./

USER nodeuser

# Expose the port the app runs on
EXPOSE 3000

# Health check built into the image
HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3000/health || exit 1

CMD ["node", "dist/index.js"]
```

Key decisions here:
- **Multi-stage build** prevents dev dependencies from leaking into production
- **Non-root user** reduces attack surface
- **Built-in HEALTHCHECK** lets Docker know when the container is truly ready

---

## The Application Health Endpoint

Every container needs a `/health` endpoint. This isn't just for Docker — load balancers, Kubernetes, and monitoring tools all rely on it:

```javascript
// src/index.js
import express from 'express';

const app = express();
const PORT = process.env.PORT || 3000;

// Track when the server started
const startTime = Date.now();
let isReady = false;

// Simulate startup tasks (DB connections, cache warming, etc.)
async function initialize() {
  console.log('Initializing application...');

  // Wait for database connection
  await connectToDatabase();

  // Warm up any caches
  await warmCache();

  isReady = true;
  console.log('Application ready');
}

// Liveness probe: is the process running?
app.get('/health/live', (req, res) => {
  res.json({ status: 'alive', uptime: Date.now() - startTime });
});

// Readiness probe: is the app ready to serve traffic?
app.get('/health/ready', (req, res) => {
  if (!isReady) {
    return res.status(503).json({
      status: 'not ready',
      message: 'Still initializing'
    });
  }

  res.json({
    status: 'ready',
    uptime: Date.now() - startTime,
    version: process.env.APP_VERSION || 'unknown'
  });
});

// Combined health check for simple setups
app.get('/health', (req, res) => {
  const status = isReady ? 200 : 503;
  res.status(status).json({
    status: isReady ? 'healthy' : 'starting',
    version: process.env.APP_VERSION,
    uptime: Date.now() - startTime
  });
});

app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
  initialize().catch(err => {
    console.error('Initialization failed:', err);
    process.exit(1);
  });
});
```

---

## Docker Compose Files for Blue-Green

We use separate compose files for each environment:

```yaml
# docker-compose.blue.yml
version: '3.8'

services:
  app-blue:
    image: ${DOCKER_IMAGE}:${IMAGE_TAG}
    container_name: app-blue
    restart: unless-stopped
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - PORT=3000
      - APP_VERSION=${IMAGE_TAG}
      - DATABASE_URL=${DATABASE_URL}
    networks:
      - app-network
    labels:
      - "deployment.color=blue"
      - "deployment.version=${IMAGE_TAG}"

networks:
  app-network:
    external: true
```

```yaml
# docker-compose.green.yml
version: '3.8'

services:
  app-green:
    image: ${DOCKER_IMAGE}:${IMAGE_TAG}
    container_name: app-green
    restart: unless-stopped
    ports:
      - "3001:3000"
    environment:
      - NODE_ENV=production
      - PORT=3000
      - APP_VERSION=${IMAGE_TAG}
      - DATABASE_URL=${DATABASE_URL}
    networks:
      - app-network
    labels:
      - "deployment.color=green"
      - "deployment.version=${IMAGE_TAG}"

networks:
  app-network:
    external: true
```

---

## The Nginx Load Balancer

Nginx handles traffic routing between blue and green. The key is using `include` directives to dynamically switch upstreams:

```nginx
# /etc/nginx/nginx.conf
events {
    worker_connections 1024;
}

http {
    upstream active_backend {
        # This file is dynamically rewritten during deployments
        include /etc/nginx/active-upstream.conf;
    }

    server {
        listen 80;
        server_name _;

        location /health {
            access_log off;
            return 200 'ok';
            add_header Content-Type text/plain;
        }

        location / {
            proxy_pass http://active_backend;
            proxy_http_version 1.1;
            proxy_set_header Upgrade $http_upgrade;
            proxy_set_header Connection 'upgrade';
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_cache_bypass $http_upgrade;

            # Important: don't fail fast during switchover
            proxy_connect_timeout 5s;
            proxy_read_timeout 60s;
        }
    }
}
```

The active upstream file looks like:

```nginx
# /etc/nginx/active-upstream.conf
# During normal operation (blue is live):
server 127.0.0.1:3000;  # blue

# After switchover to green, this becomes:
# server 127.0.0.1:3001;  # green
```

---

## The Deployment Script

This is the heart of our zero-downtime system:

```bash
#!/bin/bash
# deploy.sh
set -euo pipefail

DOCKER_IMAGE="${DOCKER_IMAGE:-myapp}"
IMAGE_TAG="${IMAGE_TAG:-latest}"
MAX_HEALTH_WAIT=120  # seconds
HEALTH_INTERVAL=5    # seconds

log() { echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*"; }
error() { log "ERROR: $*" >&2; }

# Determine which color is currently active
get_active_color() {
  if docker ps --format '{{.Names}}' | grep -q "app-blue"; then
    echo "blue"
  elif docker ps --format '{{.Names}}' | grep -q "app-green"; then
    echo "green"
  else
    echo "none"
  fi
}

# Wait for a container to pass health checks
wait_for_health() {
  local container=$1
  local port=$2
  local elapsed=0

  log "Waiting for $container to become healthy..."

  while [ $elapsed -lt $MAX_HEALTH_WAIT ]; do
    # Check Docker's built-in health status
    local health_status
    health_status=$(docker inspect --format='{{.State.Health.Status}}' "$container" 2>/dev/null || echo "unknown")

    if [ "$health_status" = "healthy" ]; then
      log "$container is healthy!"
      return 0
    fi

    # Also check HTTP directly as a fallback
    if curl -sf "http://localhost:${port}/health" > /dev/null 2>&1; then
      log "$container passed HTTP health check"
      return 0
    fi

    log "Still waiting... ($elapsed/${MAX_HEALTH_WAIT}s, status: $health_status)"
    sleep $HEALTH_INTERVAL
    elapsed=$((elapsed + HEALTH_INTERVAL))
  done

  error "$container failed to become healthy after ${MAX_HEALTH_WAIT}s"
  return 1
}

# Switch Nginx to point at new color
switch_traffic() {
  local new_color=$1
  local new_port

  if [ "$new_color" = "blue" ]; then
    new_port=3000
  else
    new_port=3001
  fi

  log "Switching traffic to $new_color (port $new_port)..."

  # Update the upstream config
  echo "server 127.0.0.1:${new_port};" > /etc/nginx/active-upstream.conf

  # Reload nginx without dropping connections
  nginx -t && nginx -s reload

  log "Traffic switched to $new_color"
}

# Main deployment flow
main() {
  log "Starting zero-downtime deployment of ${DOCKER_IMAGE}:${IMAGE_TAG}"

  local active_color
  active_color=$(get_active_color)
  log "Currently active: $active_color"

  # Determine new color
  local new_color
  if [ "$active_color" = "blue" ]; then
    new_color="green"
    new_port=3001
    old_container="app-blue"
  else
    new_color="blue"
    new_port=3000
    old_container="app-green"
  fi

  log "Deploying to $new_color slot..."

  # Export vars for docker-compose
  export DOCKER_IMAGE IMAGE_TAG

  # Pull the new image
  docker pull "${DOCKER_IMAGE}:${IMAGE_TAG}"

  # Start new environment
  docker-compose -f "docker-compose.${new_color}.yml" up -d

  # Wait for health
  if ! wait_for_health "app-${new_color}" "$new_port"; then
    error "New deployment failed health checks. Rolling back."
    docker-compose -f "docker-compose.${new_color}.yml" down
    exit 1
  fi

  # Switch traffic
  switch_traffic "$new_color"

  # Give old connections a moment to drain
  log "Draining old connections (15s)..."
  sleep 15

  # Stop old environment (if there was one)
  if [ "$active_color" != "none" ] && docker ps -a --format '{{.Names}}' | grep -q "$old_container"; then
    log "Stopping old $active_color environment..."
    docker-compose -f "docker-compose.${active_color}.yml" down
  fi

  log "Deployment complete! New version: ${IMAGE_TAG}"
}

main "$@"
```

---

## The GitHub Actions Workflow

Now we wire everything together with GitHub Actions:

```yaml
# .github/workflows/deploy.yml
name: Deploy to Production

on:
  push:
    branches: [main]
  workflow_dispatch:
    inputs:
      environment:
        description: 'Target environment'
        required: true
        default: 'production'
        type: choice
        options: [production, staging]

env:
  REGISTRY: ghcr.io
  IMAGE_NAME: ${{ github.repository }}

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'

      - name: Install dependencies
        run: npm ci

      - name: Run tests
        run: npm test

      - name: Run linting
        run: npm run lint

  build:
    needs: test
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write

    outputs:
      image-tag: ${{ steps.meta.outputs.tags }}
      image-digest: ${{ steps.build.outputs.digest }}

    steps:
      - uses: actions/checkout@v4

      - name: Set up Docker Buildx
        uses: docker/setup-buildx-action@v3

      - name: Log in to Container Registry
        uses: docker/login-action@v3
        with:
          registry: ${{ env.REGISTRY }}
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}

      - name: Extract metadata
        id: meta
        uses: docker/metadata-action@v5
        with:
          images: ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}
          tags: |
            type=sha,prefix=sha-
            type=raw,value=latest,enable={{is_default_branch}}

      - name: Build and push Docker image
        id: build
        uses: docker/build-push-action@v5
        with:
          context: .
          push: true
          tags: ${{ steps.meta.outputs.tags }}
          labels: ${{ steps.meta.outputs.labels }}
          cache-from: type=gha
          cache-to: type=gha,mode=max
          build-args: |
            BUILD_DATE=${{ github.event.head_commit.timestamp }}
            VCS_REF=${{ github.sha }}

      - name: Scan image for vulnerabilities
        uses: aquasecurity/trivy-action@master
        with:
          image-ref: ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}:sha-${{ github.sha }}
          format: 'sarif'
          output: 'trivy-results.sarif'
          severity: 'CRITICAL,HIGH'

      - name: Upload scan results
        uses: github/codeql-action/upload-sarif@v3
        if: always()
        with:
          sarif_file: 'trivy-results.sarif'

  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment: production
    concurrency:
      group: production-deploy
      cancel-in-progress: false  # Never cancel an in-flight deployment!

    steps:
      - uses: actions/checkout@v4

      - name: Deploy to server
        uses: appleboy/ssh-action@v1
        with:
          host: ${{ secrets.DEPLOY_HOST }}
          username: ${{ secrets.DEPLOY_USER }}
          key: ${{ secrets.DEPLOY_SSH_KEY }}
          envs: |
            DOCKER_IMAGE=${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}
            IMAGE_TAG=sha-${{ github.sha }}
            DATABASE_URL=${{ secrets.DATABASE_URL }}
          script: |
            cd /app

            # Pull latest deploy scripts
            git pull origin main

            # Run deployment
            DOCKER_IMAGE=$DOCKER_IMAGE \
            IMAGE_TAG=$IMAGE_TAG \
            DATABASE_URL=$DATABASE_URL \
            bash deploy.sh

      - name: Verify deployment
        uses: appleboy/ssh-action@v1
        with:
          host: ${{ secrets.DEPLOY_HOST }}
          username: ${{ secrets.DEPLOY_USER }}
          key: ${{ secrets.DEPLOY_SSH_KEY }}
          script: |
            # Verify the new version is serving traffic
            RESPONSE=$(curl -sf http://localhost/health)
            echo "Health response: $RESPONSE"

            # Verify the version matches what we deployed
            VERSION=$(echo $RESPONSE | python3 -c "import sys, json; print(json.load(sys.stdin)['version'])")
            EXPECTED="sha-${{ github.sha }}"

            if [[ "$VERSION" != *"${{ github.sha }}"* ]]; then
              echo "Version mismatch! Expected $EXPECTED, got $VERSION"
              exit 1
            fi

            echo "Deployment verified successfully!"

      - name: Notify on failure
        if: failure()
        uses: actions/github-script@v7
        with:
          script: |
            await github.rest.issues.create({
              owner: context.repo.owner,
              repo: context.repo.repo,
              title: `Deployment failed for ${context.sha.substring(0, 7)}`,
              body: `The deployment of commit ${context.sha} failed. Check the [workflow run](${context.serverUrl}/${context.repo.owner}/${context.repo.repo}/actions/runs/${context.runId}) for details.`,
              labels: ['deployment-failure']
            });
```

---

## Automatic Rollback Strategy

Sometimes deployments pass health checks but something subtler is wrong — elevated error rates, slow queries, memory leaks. Add monitoring-triggered rollback:

```yaml
# Add to your deploy job after the deployment step
      - name: Monitor post-deploy error rate
        uses: appleboy/ssh-action@v1
        with:
          host: ${{ secrets.DEPLOY_HOST }}
          username: ${{ secrets.DEPLOY_USER }}
          key: ${{ secrets.DEPLOY_SSH_KEY }}
          script: |
            #!/bin/bash

            MONITOR_DURATION=120  # Monitor for 2 minutes
            ERROR_THRESHOLD=5     # Max acceptable error rate %
            CHECK_INTERVAL=10
            elapsed=0

            echo "Monitoring error rate for ${MONITOR_DURATION}s..."

            while [ $elapsed -lt $MONITOR_DURATION ]; do
              # Check nginx error rate from logs (last 30s)
              TOTAL=$(tail -n 1000 /var/log/nginx/access.log | \
                      awk '{print $9}' | wc -l)
              ERRORS=$(tail -n 1000 /var/log/nginx/access.log | \
                       awk '$9 >= 500' | wc -l)

              if [ $TOTAL -gt 0 ]; then
                ERROR_RATE=$(( ERRORS * 100 / TOTAL ))
                echo "Error rate: ${ERROR_RATE}% (${ERRORS}/${TOTAL})"

                if [ $ERROR_RATE -gt $ERROR_THRESHOLD ]; then
                  echo "ERROR RATE TOO HIGH! Triggering automatic rollback..."
                  cd /app && bash rollback.sh
                  exit 1
                fi
              fi

              sleep $CHECK_INTERVAL
              elapsed=$((elapsed + CHECK_INTERVAL))
            done

            echo "Post-deploy monitoring passed"
```

The rollback script mirrors the deployment logic:

```bash
#!/bin/bash
# rollback.sh
set -euo pipefail

log() { echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*"; }

# Find which color is standby (not active)
ACTIVE_PORT=$(grep -oP ':\K\d+' /etc/nginx/active-upstream.conf)

if [ "$ACTIVE_PORT" = "3000" ]; then
  ROLLBACK_COLOR="green"
  ROLLBACK_PORT=3001
  FAILED_COLOR="blue"
else
  ROLLBACK_COLOR="blue"
  ROLLBACK_PORT=3000
  FAILED_COLOR="green"
fi

# Check if rollback target is still running
if ! docker ps --format '{{.Names}}' | grep -q "app-${ROLLBACK_COLOR}"; then
  log "ERROR: Rollback target app-${ROLLBACK_COLOR} is not running!"
  log "Manual intervention required."
  exit 1
fi

log "Rolling back to $ROLLBACK_COLOR..."

# Switch traffic back
echo "server 127.0.0.1:${ROLLBACK_PORT};" > /etc/nginx/active-upstream.conf
nginx -t && nginx -s reload

log "Traffic restored to $ROLLBACK_COLOR"

# Stop the failed deployment
docker-compose -f "docker-compose.${FAILED_COLOR}.yml" down

log "Rollback complete"
```

---

## Database Migration Strategy

Zero-downtime deployments get complicated when you have database migrations. The key rule: **migrations must be backward-compatible**.

Follow the expand-contract pattern:

**Phase 1 (current release): Expand**
```sql
-- Add new column as nullable (old code ignores it, new code uses it)
ALTER TABLE users ADD COLUMN email_verified BOOLEAN DEFAULT NULL;
```

**Phase 2 (next release): Migrate data**
```sql
-- Backfill data while both versions may be running
UPDATE users SET email_verified = false WHERE email_verified IS NULL;
```

**Phase 3 (following release): Contract**
```sql
-- Now safe to add NOT NULL constraint
ALTER TABLE users ALTER COLUMN email_verified SET NOT NULL;
ALTER TABLE users ALTER COLUMN email_verified SET DEFAULT false;
```

In your GitHub Actions workflow, run migrations before switching traffic:

```yaml
      - name: Run database migrations
        uses: appleboy/ssh-action@v1
        with:
          host: ${{ secrets.DEPLOY_HOST }}
          username: ${{ secrets.DEPLOY_USER }}
          key: ${{ secrets.DEPLOY_SSH_KEY }}
          script: |
            # Run migrations using the new image (before traffic switch)
            docker run --rm \
              -e DATABASE_URL=${{ secrets.DATABASE_URL }} \
              ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}:sha-${{ github.sha }} \
              npm run migrate
```

---

## Secrets Management

Never put secrets directly in your GitHub Actions YAML. Use GitHub Environments and Secrets:

```yaml
# In your workflow
- name: Deploy
  env:
    DATABASE_URL: ${{ secrets.DATABASE_URL }}
    REDIS_URL: ${{ secrets.REDIS_URL }}
    JWT_SECRET: ${{ secrets.JWT_SECRET }}
  run: |
    # These are available as environment variables
    # but never printed in logs
```

For more complex secret rotation, integrate with AWS Secrets Manager or HashiCorp Vault:

```yaml
      - name: Configure AWS credentials
        uses: aws-actions/configure-aws-credentials@v4
        with:
          role-to-assume: ${{ secrets.AWS_DEPLOY_ROLE_ARN }}
          aws-region: us-east-1

      - name: Fetch secrets from AWS
        run: |
          # Fetch and export secrets
          SECRET=$(aws secretsmanager get-secret-value \
            --secret-id prod/myapp/db \
            --query SecretString \
            --output text)
          echo "::add-mask::$SECRET"
          echo "DATABASE_URL=$SECRET" >> $GITHUB_ENV
```

---

## Testing Your Deployment Pipeline

Before relying on this in production, validate it:

```bash
# Simulate a deployment locally with Docker Desktop
export DOCKER_IMAGE=myapp
export IMAGE_TAG=v1.0.0

# Start with blue
docker-compose -f docker-compose.blue.yml up -d

# Verify it's healthy
curl http://localhost:3000/health

# Simulate a deployment to green
export IMAGE_TAG=v1.0.1
docker-compose -f docker-compose.green.yml up -d

# Wait for health
sleep 10
curl http://localhost:3001/health

# Simulate traffic switch
# (adjust port in your test nginx config)

# Verify the switch
curl http://localhost/health | jq '.version'
```

---

## Monitoring and Observability

Zero-downtime deployments are only as good as your ability to detect problems. Add structured logging and metrics:

```javascript
// Log deployment events as structured JSON
const logger = {
  deployment: (event) => {
    console.log(JSON.stringify({
      timestamp: new Date().toISOString(),
      type: 'deployment',
      event,
      version: process.env.APP_VERSION,
      hostname: os.hostname()
    }));
  }
};

// Track deployment in your APM
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    metrics.histogram('http_request_duration_ms', Date.now() - start, {
      method: req.method,
      status: res.statusCode,
      version: process.env.APP_VERSION
    });
  });
  next();
});
```

---

## Conclusion

Zero-downtime deployments are non-negotiable for production systems. The combination of Docker blue-green deployments, thorough health checks, and GitHub Actions automation gives you:

- **Instant rollback** — switch back in under a second if something goes wrong
- **Parallel validation** — new version is fully tested before receiving traffic
- **Automated guardrails** — health checks and error rate monitoring catch regressions automatically
- **Audit trail** — every deployment is tracked in your Git history and GitHub Actions logs

The initial setup takes a few hours, but the payoff is enormous: confident, frequent deployments without 2am pager alerts.

Start simple — implement the health checks and basic blue-green switching first. Add automated rollback monitoring once your baseline metrics are established. The most important thing is shipping code without fear.

---

*Wilson Xu is a DevOps engineer and technical writer. He builds developer tools and writes about infrastructure, Node.js, and CI/CD automation.*
