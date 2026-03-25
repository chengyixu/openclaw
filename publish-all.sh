#!/bin/bash
# Publish all unpublished npm packages with delays to avoid rate limiting
# Run this after rate limit clears (~24h after last burst)
# Usage: bash ~/.openclaw/publish-all.sh
LOG="/Users/wilsonxu/.openclaw/publish-results.log"
echo "=== Publish run started at $(date) ===" > "$LOG"

# Complete list of all 31 unpublished tools as of 2026-03-20
TOOLS=(
  "/Users/wilsonxu/.openclaw/api-mock"
  "/Users/wilsonxu/.openclaw/apidoc"
  "/Users/wilsonxu/.openclaw/apispec"
  "/Users/wilsonxu/.openclaw/clitest"
  "/Users/wilsonxu/.openclaw/codestats"
  "/Users/wilsonxu/.openclaw/compose-viz"
  "/Users/wilsonxu/.openclaw/csvutil"
  "/Users/wilsonxu/.openclaw/devenv"
  "/Users/wilsonxu/.openclaw/dockerutil"
  "/Users/wilsonxu/.openclaw/gitbranch"
  "/Users/wilsonxu/.openclaw/gitclean"
  "/Users/wilsonxu/.openclaw/gitlog-viz"
  "/Users/wilsonxu/.openclaw/gitpr"
  "/Users/wilsonxu/.openclaw/gitstash"
  "/Users/wilsonxu/.openclaw/httpstat"
  "/Users/wilsonxu/.openclaw/license-checker"
  "/Users/wilsonxu/.openclaw/mdlint"
  "/Users/wilsonxu/.openclaw/ncheck"
  "/Users/wilsonxu/.openclaw/nodeinfo"
  "/Users/wilsonxu/.openclaw/npmaudit"
  "/Users/wilsonxu/.openclaw/npmdeps"
  "/Users/wilsonxu/.openclaw/npminit"
  "/Users/wilsonxu/.openclaw/npmpkg"
  "/Users/wilsonxu/.openclaw/pkgsize"
  "/Users/wilsonxu/.openclaw/procmon"
  "/Users/wilsonxu/.openclaw/projinit"
  "/Users/wilsonxu/.openclaw/tokcount"
  "/Users/wilsonxu/.openclaw/tscheck"
  "/Users/wilsonxu/.openclaw/tsconfig-init"
  "/Users/wilsonxu/.openclaw/tsgen"
  "/Users/wilsonxu/.openclaw/yamlcheck"
)

SUCCESS=0
FAIL=0
SKIP=0

for dir in "${TOOLS[@]}"; do
  if [ ! -f "$dir/package.json" ]; then
    echo "SKIP (no package.json): $dir" | tee -a "$LOG"
    SKIP=$((SKIP + 1))
    continue
  fi

  name=$(node -e "console.log(require('$dir/package.json').name)" 2>/dev/null)

  # Check if already on npm
  ver=$(npm view "$name" version 2>/dev/null)
  if [ -n "$ver" ]; then
    echo "SKIP (already live): $name@$ver" | tee -a "$LOG"
    SKIP=$((SKIP + 1))
    continue
  fi

  echo "PUBLISHING: $name from $dir..." | tee -a "$LOG"
  cd "$dir"
  result=$(npm publish --access public 2>&1)
  rc=$?

  if [ $rc -eq 0 ]; then
    echo "  SUCCESS: $name" | tee -a "$LOG"
    SUCCESS=$((SUCCESS + 1))
  elif echo "$result" | grep -q "E429"; then
    echo "  RATE LIMITED: $name - stopping. Try again later." | tee -a "$LOG"
    echo "" | tee -a "$LOG"
    echo "=== PARTIAL RESULTS ===" | tee -a "$LOG"
    echo "Published: $SUCCESS" | tee -a "$LOG"
    echo "Skipped: $SKIP" | tee -a "$LOG"
    echo "Stopped at $(date)" | tee -a "$LOG"
    exit 1
  else
    echo "  FAILED: $name - $(echo "$result" | grep -iE 'ERR|error' | head -1)" | tee -a "$LOG"
    FAIL=$((FAIL + 1))
  fi

  # Wait 30 seconds between publishes to be safe
  sleep 30
done

echo "" | tee -a "$LOG"
echo "=== RESULTS ===" | tee -a "$LOG"
echo "Published: $SUCCESS" | tee -a "$LOG"
echo "Skipped (already live): $SKIP" | tee -a "$LOG"
echo "Failed: $FAIL" | tee -a "$LOG"
echo "Completed at $(date)" | tee -a "$LOG"

# Final count
count=0
for dir in /Users/wilsonxu/.openclaw/*/; do
  [ -f "$dir/package.json" ] && pname=$(node -e "console.log(require('${dir}package.json').name)" 2>/dev/null) && pver=$(npm view "$pname" version 2>/dev/null) && [ -n "$pver" ] && count=$((count+1))
done
echo "Total npm tools on registry: $count" | tee -a "$LOG"
