# GitHub Actions for Node.js: The Complete CI/CD Playbook

**Target:** Draft.dev / Honeybadger | **Words:** ~3,200 | **Category:** DevOps / CI/CD

---

## Introduction

GitHub Actions is the CI/CD platform that lives where your code lives. No separate account, no webhook configuration, no per-seat pricing for small teams. But most Node.js projects barely scratch the surface — a basic `npm test` job and call it done.

This playbook covers the full spectrum: smart caching that cuts build times by 70%, matrix builds that test across Node.js versions simultaneously, automated npm publishing with provenance, multi-environment deployments, and security scanning baked into every PR. Real workflows you can drop into production today.

---

## The Anatomy of a GitHub Actions Workflow

```yaml
# .github/workflows/ci.yml
name: CI

on:                          # Triggers
  push:
    branches: [main, develop]
  pull_request:
    branches: [main]

jobs:
  test:                      # Job ID
    runs-on: ubuntu-latest   # Runner
    steps:                   # Sequential steps
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: npm ci
      - run: npm test
```

Three concepts to internalize:
- **Triggers** (`on`): what starts the workflow
- **Jobs**: independent units that run in parallel by default
- **Steps**: sequential commands within a job

---

## Step 1: Smart Dependency Caching

The single biggest speed win. Without caching, every run downloads your entire `node_modules`.

```yaml
# .github/workflows/ci.yml
name: CI

on:
  push:
    branches: [main]
  pull_request:

jobs:
  test:
    runs-on: ubuntu-latest

    steps:
      - uses: actions/checkout@v4

      - name: Setup Node.js with cache
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'          # Caches ~/.npm based on package-lock.json hash

      - name: Install dependencies
        run: npm ci              # Always use ci, not install, in CI

      - name: Run tests
        run: npm test
```

`actions/setup-node@v4` with `cache: 'npm'` automatically:
1. Computes a cache key from `package-lock.json` hash
2. Restores the npm cache (`~/.npm`) on cache hit
3. Saves the cache after installation on cache miss

Typical result: cold run 90s → warm run 25s.

For workspaces or custom cache needs:

```yaml
      - name: Cache node_modules
        uses: actions/cache@v4
        id: cache-deps
        with:
          path: |
            node_modules
            packages/*/node_modules
          key: ${{ runner.os }}-node-${{ hashFiles('**/package-lock.json') }}
          restore-keys: |
            ${{ runner.os }}-node-

      - name: Install dependencies
        if: steps.cache-deps.outputs.cache-hit != 'true'
        run: npm ci
```

---

## Step 2: Matrix Builds — Test Across Node.js Versions

Ship with confidence that your library or app works on Node.js 18, 20, and 22:

```yaml
jobs:
  test:
    runs-on: ${{ matrix.os }}

    strategy:
      fail-fast: false           # Don't cancel other jobs on first failure
      matrix:
        node-version: [18, 20, 22]
        os: [ubuntu-latest, windows-latest, macos-latest]
        # Exclude combinations that don't make sense
        exclude:
          - os: windows-latest
            node-version: 18

    steps:
      - uses: actions/checkout@v4

      - name: Use Node.js ${{ matrix.node-version }}
        uses: actions/setup-node@v4
        with:
          node-version: ${{ matrix.node-version }}
          cache: 'npm'

      - run: npm ci
      - run: npm test

      - name: Upload coverage
        if: matrix.node-version == '20' && matrix.os == 'ubuntu-latest'
        uses: codecov/codecov-action@v4
        with:
          token: ${{ secrets.CODECOV_TOKEN }}
```

This creates a 9-job matrix (3 Node versions × 3 OSes). All run in parallel. Total time: same as one job.

---

## Step 3: Linting and Type Checking as Separate Jobs

Run lint and type checks in parallel with tests — don't block them on each other:

```yaml
jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
      - run: npm ci
      - name: Lint
        run: npm run lint
      - name: Type check
        run: npm run typecheck

  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
      - run: npm ci
      - name: Test with coverage
        run: npm run test:coverage
      - name: Upload coverage report
        uses: actions/upload-artifact@v4
        with:
          name: coverage-report
          path: coverage/

  security:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
      - run: npm ci
      - name: Audit dependencies
        run: npm audit --audit-level=high
      - name: Check for secrets in code
        uses: trufflesecurity/trufflehog@main
        with:
          path: ./
          base: ${{ github.event.repository.default_branch }}
          head: HEAD
```

---

## Step 4: Build and Test a Docker Image

For containerized Node.js apps:

```yaml
  docker-build:
    runs-on: ubuntu-latest
    needs: [lint, test]        # Only build if lint and tests pass

    steps:
      - uses: actions/checkout@v4

      - name: Set up Docker Buildx
        uses: docker/setup-buildx-action@v3

      - name: Cache Docker layers
        uses: actions/cache@v4
        with:
          path: /tmp/.buildx-cache
          key: ${{ runner.os }}-buildx-${{ github.sha }}
          restore-keys: |
            ${{ runner.os }}-buildx-

      - name: Build image
        uses: docker/build-push-action@v5
        with:
          context: .
          push: false           # Don't push on PRs
          tags: my-app:${{ github.sha }}
          cache-from: type=local,src=/tmp/.buildx-cache
          cache-to: type=local,dest=/tmp/.buildx-cache-new,mode=max
          outputs: type=docker  # Load into local daemon for testing

      # Move cache to avoid ever-growing cache
      - name: Move cache
        run: |
          rm -rf /tmp/.buildx-cache
          mv /tmp/.buildx-cache-new /tmp/.buildx-cache

      - name: Run container smoke test
        run: |
          docker run -d --name app -p 3000:3000 \
            -e NODE_ENV=production \
            my-app:${{ github.sha }}
          sleep 5
          curl -f http://localhost:3000/health || exit 1
          docker stop app
```

---

## Step 5: Automated npm Publishing with Provenance

Publish to npm automatically on version tags, with SLSA provenance:

```yaml
# .github/workflows/publish.yml
name: Publish to npm

on:
  push:
    tags:
      - 'v*.*.*'

jobs:
  publish:
    runs-on: ubuntu-latest

    # Required for npm provenance
    permissions:
      contents: read
      id-token: write    # OIDC token for provenance attestation

    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          registry-url: 'https://registry.npmjs.org'
          cache: 'npm'

      - run: npm ci

      - name: Run tests before publish
        run: npm test

      - name: Build
        run: npm run build

      - name: Publish with provenance
        run: npm publish --provenance --access public
        env:
          NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}
```

The `--provenance` flag generates a SLSA attestation linking your npm package to the exact GitHub Actions run that produced it. Users can verify the package wasn't tampered with post-build.

Set up the NPM_TOKEN:
```bash
# Generate on npmjs.com: Account Settings → Access Tokens → Granular Access Token
# Scopes: Read and write (packages), specific package name
```

Automate the version bump and tag creation:

```yaml
  # Triggered by: git tag v1.2.3 && git push --tags
  # Or use semantic-release for fully automated versioning
```

---

## Step 6: Multi-Environment Deployments

Deploy to staging on every main merge, production on releases:

```yaml
# .github/workflows/deploy.yml
name: Deploy

on:
  push:
    branches: [main]
  release:
    types: [published]

jobs:
  deploy-staging:
    runs-on: ubuntu-latest
    if: github.event_name == 'push' && github.ref == 'refs/heads/main'
    environment:
      name: staging
      url: https://staging.yourdomain.com

    steps:
      - uses: actions/checkout@v4

      - name: Deploy to Fly.io staging
        uses: superfly/flyctl-actions/setup-flyctl@master

      - run: flyctl deploy --app my-app-staging --remote-only
        env:
          FLY_API_TOKEN: ${{ secrets.FLY_API_TOKEN_STAGING }}

  deploy-production:
    runs-on: ubuntu-latest
    if: github.event_name == 'release'
    needs: []
    environment:
      name: production
      url: https://yourdomain.com

    steps:
      - uses: actions/checkout@v4

      - name: Deploy to Fly.io production
        uses: superfly/flyctl-actions/setup-flyctl@master

      - run: flyctl deploy --app my-app --remote-only
        env:
          FLY_API_TOKEN: ${{ secrets.FLY_API_TOKEN_PROD }}

      - name: Create deployment annotation
        uses: actions/github-script@v7
        with:
          script: |
            await github.rest.repos.createDeployment({
              owner: context.repo.owner,
              repo: context.repo.repo,
              ref: context.sha,
              environment: 'production',
              auto_merge: false,
              required_contexts: [],
            });
```

GitHub Environments add approval gates, deployment protection rules, and deployment logs visible on the repository homepage.

---

## Step 7: PR Status Checks and Required Checks

Enforce quality gates before merging. In `.github/workflows/ci.yml`, the important thing is job naming — these names appear in branch protection rules:

```yaml
  # This job name appears in "Required status checks"
  required-checks:
    runs-on: ubuntu-latest
    needs: [lint, test, security, docker-build]
    if: always()
    steps:
      - name: Check all jobs passed
        run: |
          if [[ "${{ needs.lint.result }}" != "success" ]] || \
             [[ "${{ needs.test.result }}" != "success" ]] || \
             [[ "${{ needs.security.result }}" != "success" ]]; then
            echo "One or more required jobs failed"
            exit 1
          fi
          echo "All checks passed"
```

Configure branch protection:
1. Repository Settings → Branches → Add rule
2. Branch name pattern: `main`
3. Check "Require status checks to pass before merging"
4. Add `required-checks` as a required check
5. Check "Require branches to be up to date before merging"

---

## Step 8: Workflow Optimizations

**Concurrency control** — cancel outdated runs on the same PR:

```yaml
concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true  # Cancel previous run if new push arrives
```

**Conditional steps** — skip expensive steps when only docs changed:

```yaml
      - name: Check changed files
        id: changes
        uses: dorny/paths-filter@v3
        with:
          filters: |
            src:
              - 'src/**'
              - 'package*.json'
            docs:
              - 'docs/**'
              - '*.md'

      - name: Run tests
        if: steps.changes.outputs.src == 'true'
        run: npm test
```

**Reusable workflows** — DRY across repositories:

```yaml
# .github/workflows/reusable-test.yml
name: Reusable Test

on:
  workflow_call:
    inputs:
      node-version:
        required: true
        type: string
    secrets:
      NPM_TOKEN:
        required: false

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: ${{ inputs.node-version }}
          cache: 'npm'
      - run: npm ci
      - run: npm test
```

```yaml
# In another repository's workflow
jobs:
  call-test:
    uses: your-org/.github/.github/workflows/reusable-test.yml@main
    with:
      node-version: '20'
    secrets: inherit
```

---

## Step 9: Secrets Management Best Practices

```yaml
# Use environment-scoped secrets for sensitive values
- name: Deploy
  env:
    DATABASE_URL: ${{ secrets.DATABASE_URL }}
    API_KEY: ${{ secrets.API_KEY }}
  run: node deploy.js

# Use repository variables for non-sensitive config
- name: Configure
  env:
    REGION: ${{ vars.DEPLOY_REGION }}
    LOG_LEVEL: ${{ vars.LOG_LEVEL }}
  run: node configure.js
```

Never do this:

```yaml
# BAD: Echoes secrets to logs
- run: echo "Token is ${{ secrets.TOKEN }}"

# BAD: Passes secrets via args (visible in process list)
- run: node deploy.js --token=${{ secrets.TOKEN }}
```

---

## Step 10: The Complete Production Workflow

Here's the full combined workflow for a production Node.js application:

```yaml
# .github/workflows/main.yml
name: CI/CD

on:
  push:
    branches: [main]
    tags: ['v*.*.*']
  pull_request:
    branches: [main]

concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: ${{ github.ref != 'refs/heads/main' }}

jobs:
  quality:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
      - run: npm ci
      - run: npm run lint
      - run: npm run typecheck
      - run: npm run test:coverage
      - uses: codecov/codecov-action@v4

  build:
    needs: quality
    runs-on: ubuntu-latest
    outputs:
      image-tag: ${{ steps.meta.outputs.tags }}
    steps:
      - uses: actions/checkout@v4
      - uses: docker/setup-buildx-action@v3
      - uses: docker/login-action@v3
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}
      - name: Extract metadata
        id: meta
        uses: docker/metadata-action@v5
        with:
          images: ghcr.io/${{ github.repository }}
          tags: |
            type=sha,prefix=sha-
            type=semver,pattern={{version}}
            type=raw,value=latest,enable=${{ github.ref == 'refs/heads/main' }}
      - uses: docker/build-push-action@v5
        with:
          push: true
          tags: ${{ steps.meta.outputs.tags }}
          cache-from: type=gha
          cache-to: type=gha,mode=max

  deploy-staging:
    if: github.ref == 'refs/heads/main'
    needs: build
    runs-on: ubuntu-latest
    environment: staging
    steps:
      - uses: actions/checkout@v4
      - uses: superfly/flyctl-actions/setup-flyctl@master
      - run: flyctl deploy --image ghcr.io/${{ github.repository }}:sha-${{ github.sha }} --app my-app-staging
        env:
          FLY_API_TOKEN: ${{ secrets.FLY_API_TOKEN_STAGING }}

  deploy-production:
    if: startsWith(github.ref, 'refs/tags/v')
    needs: build
    runs-on: ubuntu-latest
    environment: production
    steps:
      - uses: actions/checkout@v4
      - uses: superfly/flyctl-actions/setup-flyctl@master
      - run: flyctl deploy --image ghcr.io/${{ github.repository }}:${{ github.ref_name }} --app my-app
        env:
          FLY_API_TOKEN: ${{ secrets.FLY_API_TOKEN_PROD }}

  publish-npm:
    if: startsWith(github.ref, 'refs/tags/v')
    needs: build
    runs-on: ubuntu-latest
    permissions:
      contents: read
      id-token: write
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          registry-url: 'https://registry.npmjs.org'
          cache: 'npm'
      - run: npm ci
      - run: npm publish --provenance --access public
        env:
          NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}
```

---

## Debugging Workflows

```bash
# Enable step debug logging
# Add repository secret: ACTIONS_STEP_DEBUG = true

# Enable runner debug logging
# Add repository secret: ACTIONS_RUNNER_DEBUG = true

# Re-run failed jobs without re-running the whole workflow
# In GitHub UI: Actions → Workflow run → Re-run failed jobs
```

Use `act` for local testing:

```bash
npm install -g @nektos/act

# Run the CI workflow locally
act push

# Run with specific event payload
act push -e .github/events/push.json

# List all jobs
act --list
```

---

## Conclusion

A well-crafted GitHub Actions setup delivers:
- **Fast feedback**: parallel jobs, smart caching, 70%+ faster runs
- **Confidence**: matrix builds proving compatibility across Node versions
- **Safety**: automated security scanning and audit on every PR
- **Automation**: npm publishing with provenance, multi-environment deploys
- **Control**: branch protection, environment approvals, concurrency limits

The patterns here scale from solo projects to enterprise monorepos. Start with the caching and matrix builds — those alone will transform your CI experience. Layer in provenance publishing and multi-environment deployments as your project matures.

The entire setup lives in `.github/workflows/`. No separate CI dashboard, no per-seat billing, no webhook debugging. Just YAML files alongside your code.

---

*Wilson Xu is a software engineer focused on Node.js tooling, CI/CD automation, and developer productivity.*
