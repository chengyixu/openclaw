# Docker Multi-Stage Builds: Shrink Your Images from 1GB to 50MB

**By Wilson Xu**

---

Production Docker images have a weight problem. A freshly scaffolded Node.js application — barely a hundred lines of business logic — routinely ships as a 1.2 GB image because it carries every development dependency, compiler toolchain, and build artifact that was ever needed to produce it. Those gigabytes get pushed to every container registry, pulled onto every cluster node, and scanned by every vulnerability scanner. The bill shows up in bandwidth costs, deployment latency, and CVE reports.

Multi-stage builds are Docker's direct answer to this. Available since Docker 17.05 and now the standard for production images, multi-stage builds let you describe an entire build pipeline inside a single `Dockerfile`, discarding every intermediate layer before the final image lands in your registry. This article walks through the mechanics and then applies them to Node.js, Go, and Python — with complete, production-ready Dockerfiles for each.

---

## 1. The Problem: Bloated Images in Production

Every `RUN`, `COPY`, and `ADD` instruction adds a layer to your Docker image. Layers are immutable and additive: even if you `RUN rm -rf /tmp/build`, the files exist forever in the layer that created them. The typical single-stage build for a compiled language looks like this:

```
Base OS image        ~100 MB
+ Build toolchain    ~400 MB   (gcc, make, cmake...)
+ Language runtime   ~150 MB   (node, python, go...)
+ dev dependencies   ~300 MB   (webpack, jest, mypy...)
+ source code        ~   5 MB
= Production image  ~955 MB
```

Your application is 5 MB. The image is almost 1 GB. Every CVE scanner alert, every `docker pull` on a cold node, every image registry storage bill reflects that 955 MB of waste.

### Why single-stage cleanup doesn't work

The instinct is to chain `RUN` commands with `&&` and `rm -rf`:

```dockerfile
RUN apt-get install -y build-essential \
    && make \
    && apt-get remove -y build-essential \
    && rm -rf /var/lib/apt/lists/*
```

This helps at the margins but the moment any `RUN` instruction creates a file, that file is immortal in the layer union stack. You need a fundamentally different model.

---

## 2. Multi-Stage Build Syntax and Mechanics

A multi-stage Dockerfile uses multiple `FROM` instructions. Each `FROM` begins a new stage with its own filesystem. You can selectively copy artifacts from one stage into another with `COPY --from=<stage>`.

```dockerfile
# Stage 1: build
FROM node:20-alpine AS builder
WORKDIR /app
COPY . .
RUN npm ci && npm run build

# Stage 2: run
FROM node:20-alpine AS runner
WORKDIR /app
COPY --from=builder /app/dist ./dist
CMD ["node", "dist/index.js"]
```

The key insight: the `builder` stage — with all its `node_modules`, source files, and dev tooling — is **never included in the final image**. Docker builds all stages but only exports the last one (or the stage you name with `--target`).

### Named stages and `--target`

```bash
# Build only the builder stage (useful for CI test runs)
docker build --target builder -t myapp:test .

# Build the final production image
docker build -t myapp:prod .
```

Named stages also allow you to reference any prior stage in `COPY --from`, enabling complex dependency graphs:

```dockerfile
FROM golang:1.22 AS go-deps
FROM node:20 AS node-deps
FROM ubuntu:22.04 AS final
COPY --from=go-deps /usr/local/go/bin/go /usr/local/bin/go
COPY --from=node-deps /usr/local/bin/node /usr/local/bin/node
```

---

## 3. Node.js: From 1.2 GB to 80 MB

A typical Express or Next.js application installed with all dev dependencies — TypeScript, ESLint, Jest, Webpack — bloats to over 1 GB. The pattern is always the same: compile TypeScript, run tests, discard everything except the compiled output and production dependencies.

```dockerfile
# ---- Stage 1: Install all deps and build ----
FROM node:20-alpine AS builder

WORKDIR /app

# Copy manifests first — this layer is cached as long as
# package.json and package-lock.json don't change
COPY package.json package-lock.json ./
RUN npm ci

# Now copy source and build
COPY tsconfig.json ./
COPY src/ ./src/
RUN npm run build

# ---- Stage 2: Prune to production deps only ----
FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# ---- Stage 3: Minimal runtime image ----
FROM node:20-alpine AS runner

ENV NODE_ENV=production
WORKDIR /app

# Non-root user for security
RUN addgroup -S appgroup && adduser -S appuser -G appgroup
USER appuser

COPY --from=deps /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist

EXPOSE 3000
CMD ["node", "dist/index.js"]
```

**Result**: The `runner` stage contains only the Alpine base (~5 MB), the production `node_modules` (varies but typically 30–60 MB), and the compiled `dist/` output. A project that was 1.2 GB is now 75–90 MB.

The three-stage split (full build, prod-only deps, runner) is deliberate. The `deps` stage is cache-friendly: if your source code changes but your `package.json` doesn't, the `deps` stage is served entirely from cache while only `builder` re-runs.

---

## 4. Go: From 800 MB to 15 MB

Go is the showcase language for multi-stage builds because it can produce a completely self-contained static binary. No runtime, no shared libraries, nothing.

```dockerfile
# ---- Stage 1: Build ----
FROM golang:1.22-alpine AS builder

WORKDIR /app

# Download dependencies first for layer caching
COPY go.mod go.sum ./
RUN go mod download

COPY . .

# CGO_ENABLED=0 produces a fully static binary
# GOOS=linux ensures the binary runs in the container
RUN CGO_ENABLED=0 GOOS=linux go build \
    -ldflags="-w -s" \
    -o server \
    ./cmd/server

# ---- Stage 2: Minimal runtime ----
FROM scratch AS runner

# Copy SSL certificates for HTTPS calls
COPY --from=builder /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/

# Copy the static binary — this is the entire image
COPY --from=builder /app/server /server

EXPOSE 8080
ENTRYPOINT ["/server"]
```

`FROM scratch` is Docker's empty image — zero bytes. The final image is literally just your binary plus CA certificates. A binary compiled with `-ldflags="-w -s"` (strip debug symbols and symbol table) typically lands between 8 and 20 MB.

**The `CGO_ENABLED=0` trick**: CGO is Go's foreign function interface to C. When it's enabled (the default), the Go toolchain links against the host's C library, producing a binary that depends on `glibc` or `musl` at runtime. Set `CGO_ENABLED=0` and the Go compiler produces a pure Go binary with no shared library dependencies — safe to run in `scratch` or `distroless/static`.

**Before**: 800 MB (golang base with full toolchain)  
**After**: 10–20 MB (just the binary + certs)

---

## 5. Python: Multi-Stage Optimization

Python is trickier than Go because it's interpreted — you always need a Python runtime in the final image. The wins come from eliminating build tools, compiler headers, and dev dependencies.

```dockerfile
# ---- Stage 1: Build wheels ----
FROM python:3.12-slim AS builder

WORKDIR /app

# Install build deps (only needed for compiling C extensions)
RUN apt-get update && apt-get install -y \
    build-essential \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
# Build wheels into /wheels — compiled artifacts we can copy
RUN pip wheel --no-cache-dir --wheel-dir /wheels -r requirements.txt

# ---- Stage 2: Runtime ----
FROM python:3.12-slim AS runner

WORKDIR /app

# Install only the pre-built wheels — no compiler needed
COPY --from=builder /wheels /wheels
RUN pip install --no-cache-dir --no-index --find-links /wheels /wheels/*.whl \
    && rm -rf /wheels

# Copy application source
COPY src/ ./src/

RUN adduser --system --group appuser
USER appuser

CMD ["python", "-m", "src.main"]
```

The `builder` stage compiles C extensions (like `psycopg2`, `cryptography`, `Pillow`) and packages them as wheels. The `runner` stage installs from pre-built wheels — no `gcc`, no `libpq-dev`, no `build-essential` needed at runtime.

**Variant: virtual environment approach**

For applications using `venv`, copying the entire virtualenv is clean and explicit:

```dockerfile
FROM python:3.12-slim AS builder
RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

FROM python:3.12-slim AS runner
COPY --from=builder /opt/venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"
COPY src/ ./src/
CMD ["python", "-m", "src.main"]
```

**Result**: A FastAPI or Django application drops from ~600 MB (python + build tools + dev deps) to ~150–200 MB (slim Python + only production packages).

---

## 6. Build Cache Optimization: Copy Manifests Before Source

The single highest-leverage optimization in any Dockerfile is layer ordering. Docker's build cache invalidates every layer after the first changed instruction. If you `COPY . .` before installing dependencies, every source code change — including editing a comment — busts the dependency installation cache and forces a full `npm ci` or `pip install`.

**Wrong order** (breaks cache on every source change):
```dockerfile
COPY . .                    # changes every time code changes
RUN npm ci                  # re-runs every time, even if package.json unchanged
```

**Right order** (cache-friendly):
```dockerfile
COPY package.json package-lock.json ./    # changes only when deps change
RUN npm ci                                # cached unless package.json changed
COPY . .                                  # changes freely without busting npm ci
RUN npm run build
```

The same pattern applies universally:
- Python: `COPY requirements.txt .` → `pip install` → `COPY . .`
- Go: `COPY go.mod go.sum .` → `go mod download` → `COPY . .`
- Rust: `COPY Cargo.toml Cargo.lock .` → `cargo fetch` → `COPY . .`
- Ruby: `COPY Gemfile Gemfile.lock .` → `bundle install` → `COPY . .`

In CI environments where Docker layer caches are cold, proper ordering turns a 4-minute build into a 30-second one.

---

## 7. .dockerignore Best Practices

Every `COPY . .` instruction sends the entire Docker build context (the directory you pass to `docker build`) to the Docker daemon. Without a `.dockerignore`, you're sending `node_modules/` (hundreds of MB), `.git/` (tens of MB of history), test fixtures, local `.env` files, and IDE configs.

A production-grade `.dockerignore` for a Node.js project:

```
# Dependencies installed in container
node_modules/
npm-debug.log*

# Build outputs
dist/
build/
.next/
out/

# Version control
.git/
.gitignore

# Local environment
.env
.env.local
.env.*.local

# Test artifacts
coverage/
__tests__/
*.test.ts
*.spec.ts

# IDE
.vscode/
.idea/
*.swp

# OS
.DS_Store
Thumbs.db

# Docker itself
Dockerfile*
.dockerignore
docker-compose*.yml
```

The impact is significant: a project that sends a 1.2 GB build context without `.dockerignore` drops to a few MB with it. Build initiation goes from "waiting 30 seconds for context upload" to instant.

---

## 8. Distroless vs. Alpine Base Images

Once you've eliminated build stages, the next question is which base image to use for the runtime stage. Two families dominate: Alpine Linux and Google's Distroless images.

### Alpine Linux

Alpine is a minimal Linux distribution built on musl libc and BusyBox. The base image is ~5 MB. It includes a package manager (`apk`), a shell (`sh`), and standard UNIX utilities — enough to debug a container interactively.

```dockerfile
FROM node:20-alpine   # ~135 MB with Node.js
FROM python:3.12-alpine  # ~55 MB with Python
```

**Pros**: Small, familiar, has a shell for debugging, active package ecosystem.  
**Cons**: Uses musl instead of glibc — some packages behave differently or require compilation. Not ideal for security-hardened environments.

### Distroless

Google's Distroless images contain only the application runtime and its dependencies — no shell, no package manager, no `ls`, no `wget`. They are designed for production containers that should never be interactively accessible.

```dockerfile
FROM gcr.io/distroless/nodejs20-debian12  # Node.js on Debian
FROM gcr.io/distroless/python3-debian12   # Python on Debian
FROM gcr.io/distroless/static-debian12    # For static binaries (Go)
FROM gcr.io/distroless/base-debian12      # Glibc, for CGO Go binaries
```

**Pros**: Minimal attack surface (no shell = no shell injection), smaller CVE footprint, clear security posture for compliance.  
**Cons**: No interactive debugging in production. Pair with a debug variant during development: `gcr.io/distroless/nodejs20-debian12:debug` includes BusyBox.

### Size comparison for a Node.js API

| Base image | Final image size |
|---|---|
| `node:20` (Debian) | ~180 MB + deps |
| `node:20-slim` | ~65 MB + deps |
| `node:20-alpine` | ~45 MB + deps |
| `gcr.io/distroless/nodejs20-debian12` | ~55 MB + deps |

For Go with a static binary, `scratch` or `distroless/static` win outright with images under 20 MB.

---

## 9. BuildKit Features: `--mount=type=cache` and `--secret`

Docker BuildKit (enabled by default since Docker 23) extends `RUN` with mount flags that dramatically improve build performance and security.

### `--mount=type=cache`: Persistent package caches

Package managers maintain local caches between invocations. Without BuildKit mounts, every `docker build` starts with a cold cache. With `--mount=type=cache`, the package manager's cache directory is persisted across builds on the same machine:

```dockerfile
# syntax=docker/dockerfile:1
FROM node:20-alpine AS builder

WORKDIR /app
COPY package.json package-lock.json ./

# npm's cache is persisted in /root/.npm across builds
RUN --mount=type=cache,target=/root/.npm \
    npm ci

COPY . .
RUN npm run build
```

```dockerfile
# Python with pip cache
FROM python:3.12-slim AS builder

COPY requirements.txt .
RUN --mount=type=cache,target=/root/.cache/pip \
    pip install --no-cache-dir -r requirements.txt
```

```dockerfile
# Go module cache
FROM golang:1.22-alpine AS builder

WORKDIR /app
COPY go.mod go.sum ./

RUN --mount=type=cache,target=/go/pkg/mod \
    go mod download

COPY . .
RUN --mount=type=cache,target=/go/pkg/mod \
    --mount=type=cache,target=/root/.cache/go-build \
    CGO_ENABLED=0 go build -o server ./cmd/server
```

The Go example caches both the module download cache (`/go/pkg/mod`) and the build cache (`/root/.cache/go-build`). On subsequent builds where source files haven't changed, `go build` completes in seconds instead of minutes.

### `--mount=type=secret`: Build-time secrets without leaking them

Passing secrets (API keys, private package registry tokens) as `ARG` or `ENV` is dangerous — they appear in `docker history` and in intermediate layers. `--mount=type=secret` injects a secret as a file that exists only during that `RUN` instruction and never appears in any layer:

```dockerfile
# syntax=docker/dockerfile:1
FROM node:20-alpine AS builder

WORKDIR /app
COPY package.json package-lock.json ./

# .npmrc with private registry token is mounted but NOT baked into the image
RUN --mount=type=secret,id=npmrc,target=/root/.npmrc \
    npm ci

COPY . .
RUN npm run build
```

Build with:
```bash
docker build --secret id=npmrc,src=$HOME/.npmrc -t myapp .
```

The `.npmrc` file (containing your private registry credentials) is available during `npm ci` but is completely absent from the final image and every intermediate layer.

---

## 10. CI/CD: Layer Caching in GitHub Actions

The gains from multi-stage builds and BuildKit cache mounts are maximized when the build cache is preserved between CI runs. GitHub Actions provides two mechanisms.

### Using `actions/cache` with Docker layer caching

```yaml
name: Build and Push

on:
  push:
    branches: [main]

jobs:
  build:
    runs-on: ubuntu-latest

    steps:
      - uses: actions/checkout@v4

      - name: Set up Docker Buildx
        uses: docker/setup-buildx-action@v3

      - name: Log in to registry
        uses: docker/login-action@v3
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}

      - name: Build and push
        uses: docker/build-push-action@v5
        with:
          context: .
          push: true
          tags: ghcr.io/${{ github.repository }}:latest
          # Cache layers in GitHub Actions cache
          cache-from: type=gha
          cache-to: type=gha,mode=max
```

`type=gha` uses the GitHub Actions cache as a BuildKit cache backend. `mode=max` exports all layers (including intermediate stages), so the `builder` stage is also cached. On a cache hit, a 4-minute Node.js build typically completes in under 60 seconds.

### Registry-based cache (better for distributed teams)

If multiple CI runners share a container registry, use `type=registry` to persist the cache in the registry itself:

```yaml
- name: Build and push
  uses: docker/build-push-action@v5
  with:
    context: .
    push: true
    tags: ghcr.io/myorg/myapp:latest
    cache-from: type=registry,ref=ghcr.io/myorg/myapp:buildcache
    cache-to: type=registry,ref=ghcr.io/myorg/myapp:buildcache,mode=max
```

This works across machines with no shared filesystem, making it ideal for autoscaled CI fleets.

### Targeting specific stages in CI

Use `--target` to build only the stage needed for a given CI job:

```yaml
- name: Build test stage
  run: |
    docker build \
      --target builder \
      --cache-from type=gha \
      --cache-to type=gha,mode=max \
      -t myapp:test .

- name: Run tests
  run: docker run --rm myapp:test npm test

- name: Build production stage
  run: |
    docker build \
      --cache-from type=gha \
      -t myapp:prod .
```

This separates test execution (on the `builder` stage with dev deps) from production image building, while sharing the layer cache between both jobs.

---

## Putting It All Together: Checklist

Before shipping a Dockerfile to production, run through this list:

1. **Multi-stage**: Is the build toolchain in a separate stage from the runtime?
2. **Cache order**: Are manifests (`package.json`, `go.mod`, `requirements.txt`) copied before source?
3. **`.dockerignore`**: Is `node_modules/`, `.git/`, and local env excluded?
4. **Base image**: Is the runtime stage using Alpine or Distroless, not the full Debian base?
5. **Non-root user**: Is the application running as a non-root user?
6. **Static binary** (Go): Is `CGO_ENABLED=0` set? Are `-ldflags="-w -s"` applied?
7. **BuildKit cache mounts**: Are `--mount=type=cache` mounts in place for slow package managers?
8. **Secrets**: Are credentials passed via `--mount=type=secret`, not `ARG` or `ENV`?
9. **CI caching**: Is `cache-from`/`cache-to` configured in the CI pipeline?

### Size summary across languages

| Language | Before | After | Reduction |
|---|---|---|---|
| Node.js (Express + TypeScript) | 1.2 GB | 80 MB | 93% |
| Go (HTTP service) | 800 MB | 15 MB | 98% |
| Python (FastAPI + C extensions) | 600 MB | 160 MB | 73% |

These aren't theoretical numbers. They're consistent with real applications measured in production environments.

---

## Conclusion

Multi-stage builds are not a micro-optimization — they are the correct architecture for production Docker images. The developer machine accumulates toolchains and build artifacts because they're useful for development. The production cluster should carry exactly what it needs to run the application: no more.

The techniques in this article compose well. Start with the two-stage split (builder + runner). Add proper cache ordering. Add `.dockerignore`. Graduate to BuildKit cache mounts as your build times grow. Configure CI layer caching to protect the gains. Each step compounds: a 4-minute cold build becomes 45 seconds; a 1 GB image becomes 80 MB; your CVE scan report drops from three pages to half a page.

The Dockerfiles shown here are starting points, not templates. Your application's dependency tree will differ, your base image choice should reflect your security posture, and your CI setup will have its own constraints. But the principles are universal: build artifacts are not runtime artifacts, layer cache is a resource worth managing, and secrets should never touch an image layer.

---

*Wilson Xu is a software engineer specializing in DevOps tooling and container infrastructure. He writes about developer productivity, deployment pipelines, and platform engineering.*
