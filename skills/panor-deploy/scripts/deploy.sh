#!/usr/bin/env bash
# Deploy build output to Panor backend server
# Usage: deploy.sh [project-name] [build-cmd]
#   project-name: folder name on server (default: current directory name)
#   build-cmd: build command (default: auto-detect)

set -euo pipefail

PROJECT_NAME="${1:-$(basename "$(pwd)")}"
BUILD_CMD="${2:-}"
REMOTE_HOST="panor"
REMOTE_BASE="/www/wwwroot/www.panor.tech"
REMOTE_PATH="${REMOTE_BASE}/${PROJECT_NAME}"
URL="https://panor.tech/${PROJECT_NAME}"

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

info()  { echo -e "${GREEN}[deploy]${NC} $*"; }
warn()  { echo -e "${YELLOW}[deploy]${NC} $*"; }
error() { echo -e "${RED}[deploy]${NC} $*" >&2; }

# Auto-detect build command
if [[ -z "$BUILD_CMD" ]]; then
    if [[ -f "package.json" ]]; then
        if command -v bun &>/dev/null && [[ -f "bun.lockb" ]]; then
            BUILD_CMD="bun run build"
        elif command -v pnpm &>/dev/null && [[ -f "pnpm-lock.yaml" ]]; then
            BUILD_CMD="pnpm run build"
        elif command -v yarn &>/dev/null && [[ -f "yarn.lock" ]]; then
            BUILD_CMD="yarn build"
        else
            BUILD_CMD="npm run build"
        fi
    else
        error "No package.json found. Cannot auto-detect build command."
        exit 1
    fi
fi

# Determine dist directory
DIST_DIR="dist"
if [[ -f "package.json" ]]; then
    # Check for Next.js (outputs to .next or out)
    if grep -q '"next"' package.json 2>/dev/null; then
        if grep -q '"export"' package.json 2>/dev/null; then
            DIST_DIR="out"
        fi
    fi
fi

# Step 1: Build
info "Building with: ${BUILD_CMD}"
eval "$BUILD_CMD"

if [[ ! -d "$DIST_DIR" ]]; then
    error "Build output directory '${DIST_DIR}' not found."
    exit 1
fi

info "Build output: ${DIST_DIR}/ ($(du -sh "$DIST_DIR" | cut -f1))"

# Step 2: Create remote directory if needed
info "Ensuring remote directory exists: ${REMOTE_PATH}"
ssh "$REMOTE_HOST" "mkdir -p '${REMOTE_PATH}'"

# Step 3: Rsync
info "Deploying to ${REMOTE_HOST}:${REMOTE_PATH}"
rsync -avz --delete \
    "${DIST_DIR}/" \
    "${REMOTE_HOST}:${REMOTE_PATH}/"

# Step 4: Set permissions
ssh "$REMOTE_HOST" "chmod -R 755 '${REMOTE_PATH}'"

info "Deploy complete!"
info "URL: ${URL}"
echo ""
echo "$URL"
