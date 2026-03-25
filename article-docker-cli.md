# Dockerize Your Node.js CLI Tool in 5 Minutes

You built a slick Node.js CLI tool. It works on your machine. But your users hit `npx your-tool` and get hit with Node version mismatches, missing native dependencies, or platform-specific bugs you never saw coming.

Docker fixes all of that. One image, every platform, zero "works on my machine" excuses.

This guide gets you from bare CLI tool to a published, auto-built Docker image in under five minutes. No fluff. Just the commands you need.

## Why Docker for CLI Tools?

Most developers associate Docker with web services — APIs, databases, background workers. But Docker is quietly one of the best distribution mechanisms for CLI tools, and here is why:

**Consistent environment.** Your tool depends on Node 20, sharp for image processing, and a specific version of libvips? Bake it all into the image. Users never install a thing.

**Cross-platform distribution.** One `docker run` command works on macOS, Linux, and Windows. No need to maintain separate binaries or deal with pkg/nexe compilation headaches.

**Version pinning made trivial.** Users can pin `myorg/mytool:1.2.3` and get exactly that version, forever. No accidental upgrades breaking their CI pipelines.

**Security isolation.** The tool runs in its own container. It cannot touch the host filesystem unless you explicitly mount volumes. That is a feature, not a limitation.

The tradeoff? Users need Docker installed. But in 2026, Docker Desktop ships on virtually every developer machine, and CI environments have it by default.

## The Minimal Dockerfile (10 Lines)

Let's say you have a standard Node.js CLI tool with this structure:

```
my-cli/
  package.json
  bin/
    cli.js
  src/
    index.js
```

Here is the simplest possible Dockerfile:

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
RUN chmod +x bin/cli.js
ENTRYPOINT ["node", "bin/cli.js"]
```

Seven lines. That is it. Let's break down what each line does:

- `FROM node:20-alpine` — Start from the official Node.js 20 image on Alpine Linux. Alpine is tiny (~5MB base) which keeps your image small.
- `WORKDIR /app` — Set the working directory inside the container.
- `COPY package*.json ./` — Copy package.json and package-lock.json first. This layer gets cached, so reinstalls only happen when dependencies change.
- `RUN npm ci --omit=dev` — Install production dependencies only. `npm ci` is faster and more deterministic than `npm install`.
- `COPY . .` — Copy the rest of your source code.
- `RUN chmod +x bin/cli.js` — Ensure the entry point is executable.
- `ENTRYPOINT ["node", "bin/cli.js"]` — Set the default command. Using ENTRYPOINT (not CMD) means users can pass arguments directly: `docker run myorg/mytool --help`.

Build and test it:

```bash
docker build -t mytool .
docker run --rm mytool --help
docker run --rm mytool analyze ./data
```

The `--rm` flag removes the container after it exits. CLI tools are ephemeral — you do not want hundreds of stopped containers cluttering up `docker ps -a`.

## Multi-Stage Build for Smaller Images

That basic Dockerfile works, but the image includes npm, the full Node.js installation toolchain, and cached package metadata you will never need at runtime. A multi-stage build cuts the fat:

```dockerfile
# Stage 1: Install dependencies
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev

# Stage 2: Production image
FROM node:20-alpine AS runtime
WORKDIR /app
COPY --from=builder /app/node_modules ./node_modules
COPY . .
RUN chmod +x bin/cli.js

# Drop privileges
RUN addgroup -S appgroup && adduser -S appuser -G appgroup
USER appuser

ENTRYPOINT ["node", "bin/cli.js"]
```

What changed:

1. **Two stages.** The `builder` stage installs dependencies. The `runtime` stage copies only `node_modules` from the builder — no npm cache, no build artifacts.
2. **Non-root user.** The `appuser` runs your tool without root privileges. This matters when users mount host directories.

The image size difference is meaningful. A typical CLI tool goes from ~180MB (single stage) to ~120MB (multi-stage). If you want to go even smaller, consider `node:20-alpine` with tree-shaking or bundling your code with esbuild first:

```dockerfile
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npx esbuild src/index.js --bundle --platform=node --outfile=dist/cli.js

FROM node:20-alpine
WORKDIR /app
COPY --from=builder /app/dist/cli.js ./cli.js
ENTRYPOINT ["node", "cli.js"]
```

This bundles everything into a single file. The final image contains just Node.js and one JavaScript file. Image size: ~50MB.

## Publishing to Docker Hub

Create a Docker Hub account if you do not have one, then:

```bash
# Log in (one time)
docker login

# Tag your image
docker tag mytool myorg/mytool:1.0.0
docker tag mytool myorg/mytool:latest

# Push
docker push myorg/mytool:1.0.0
docker push myorg/mytool:latest
```

Always push both a specific version tag and `latest`. Users who want stability pin the version. Users who want convenience use `latest`.

Now anyone in the world can run your tool:

```bash
docker run --rm myorg/mytool --help
docker run --rm -v $(pwd):/data myorg/mytool analyze /data/input.csv
```

That `-v $(pwd):/data` flag mounts the current directory into the container. If your CLI tool reads or writes files, this is how users give it access.

### A Note on Docker Hub Naming

Pick an organization name (`myorg`) or use your Docker Hub username. The image name should match your CLI tool name. Keep it lowercase, use hyphens not underscores:

```
# Good
myorg/csv-analyzer:1.2.0
myorg/repo-readme-gen:latest

# Bad
myOrg/CSV_Analyzer:v1.2.0
```

## GitHub Actions: Auto-Build and Push on Release

The real power move is automating everything. When you push a git tag, GitHub Actions builds the Docker image and publishes it to Docker Hub automatically.

Create `.github/workflows/docker-publish.yml`:

```yaml
name: Build and Push Docker Image

on:
  push:
    tags:
      - 'v*'

env:
  REGISTRY: docker.io
  IMAGE_NAME: myorg/mytool

jobs:
  build-and-push:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write

    steps:
      - name: Checkout
        uses: actions/checkout@v4

      - name: Set up Docker Buildx
        uses: docker/setup-buildx-action@v3

      - name: Log in to Docker Hub
        uses: docker/login-action@v3
        with:
          username: ${{ secrets.DOCKERHUB_USERNAME }}
          password: ${{ secrets.DOCKERHUB_TOKEN }}

      - name: Extract version from tag
        id: version
        run: echo "VERSION=${GITHUB_REF#refs/tags/v}" >> $GITHUB_OUTPUT

      - name: Build and push
        uses: docker/build-push-action@v5
        with:
          context: .
          push: true
          platforms: linux/amd64,linux/arm64
          tags: |
            ${{ env.IMAGE_NAME }}:${{ steps.version.outputs.VERSION }}
            ${{ env.IMAGE_NAME }}:latest
          cache-from: type=gha
          cache-to: type=gha,mode=max
```

Key details worth noting:

- **Triggers on version tags.** Push `v1.2.3` and the workflow fires. No manual steps.
- **Multi-platform builds.** `linux/amd64,linux/arm64` means the image works on Intel/AMD machines and ARM machines (including Apple Silicon Macs running Docker).
- **GitHub Actions cache.** `cache-from: type=gha` reuses layers from previous builds, cutting build times from minutes to seconds.
- **Two tags per release.** Both `1.2.3` and `latest` get pushed.

### Setting Up Secrets

Add two secrets to your GitHub repo (Settings > Secrets and variables > Actions):

- `DOCKERHUB_USERNAME` — your Docker Hub username
- `DOCKERHUB_TOKEN` — a Docker Hub access token (create one at hub.docker.com under Account Settings > Security)

### Publishing a Release

```bash
# Bump version in package.json
npm version patch  # or minor, or major

# Push the tag
git push origin --tags
```

That is it. GitHub Actions picks up the tag, builds the multi-architecture image, and pushes it to Docker Hub. Your users get the new version by pulling `latest` or pinning the specific tag.

## Handling File I/O

CLI tools that process files need special attention in Docker. The container filesystem is isolated, so you must mount host directories:

```bash
# Read a file from the current directory
docker run --rm -v $(pwd):/data mytool process /data/input.json

# Write output to the current directory
docker run --rm -v $(pwd):/data mytool generate --output /data/result.csv
```

Make this easier for users by documenting a shell alias:

```bash
# Add to ~/.bashrc or ~/.zshrc
alias mytool='docker run --rm -v $(pwd):/data myorg/mytool'

# Now use it naturally
mytool process input.json
mytool generate --output result.csv
```

With the alias in place, the Docker-based tool feels identical to a locally installed one.

## Common Pitfalls and How to Avoid Them

A few things will bite you if you are not paying attention:

**Forgetting `.dockerignore`.** Without it, `COPY . .` sends your entire project to the Docker daemon — including `node_modules`, `.git`, test fixtures, and everything else. Create a `.dockerignore` file:

```
node_modules
.git
.github
*.md
test
coverage
.env
```

This speeds up builds dramatically and keeps secrets out of your image.

**Using CMD instead of ENTRYPOINT.** If you use `CMD ["node", "bin/cli.js"]`, users have to run `docker run mytool node bin/cli.js --help` instead of `docker run mytool --help`. ENTRYPOINT makes the container behave like a binary.

**Not handling signals.** Node.js inside Docker does not always receive SIGTERM properly. If your CLI tool does long-running work, add a signal handler:

```javascript
process.on('SIGTERM', () => {
  console.log('Shutting down...');
  process.exit(0);
});
```

Or use `--init` when running: `docker run --rm --init mytool long-task`. The `--init` flag adds tini as PID 1, which forwards signals correctly.

**Hardcoding file paths.** Never hardcode `/home/user/data` or similar paths in your CLI tool. Use relative paths or accept paths as arguments. Inside a container, the filesystem is completely different from the host.

## Quick Reference

Here is the complete checklist, start to finish:

```
1. Add Dockerfile to your project root
2. docker build -t mytool .
3. docker run --rm mytool --help        (test it)
4. docker login
5. docker tag mytool myorg/mytool:1.0.0
6. docker push myorg/mytool:1.0.0
7. Add .github/workflows/docker-publish.yml
8. Add DOCKERHUB_USERNAME and DOCKERHUB_TOKEN secrets
9. git tag v1.0.0 && git push origin --tags
```

Nine steps. Five minutes. Your CLI tool now ships as a Docker image that works everywhere, builds automatically, and never breaks because someone is stuck on Node 14.

Stop shipping CLI tools that only work on your machine. Dockerize them.
