#!/bin/bash
# 24/7 Auto Bounty Hunter — runs via cron every 30 min
# Scans Expensify + general GitHub for fresh bounties, auto-submits proposals

export PATH="/Users/wilsonxu/.nvm/versions/node/v24.11.1/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
LOG="/Users/wilsonxu/.openclaw/auto-bounty.log"

echo "[$(date -u)] === Auto Bounty Hunt ===" >> "$LOG"

# 1. Run bounty monitor first
node /Users/wilsonxu/.openclaw/bounty-monitor.js >> "$LOG" 2>&1

# 2. Check Expensify for issues < 1 hour old with < 5 comments
FRESH=$(gh search issues --repo=Expensify/App --label="Help Wanted" --state=open --sort=created --order=desc --limit=5 --json number,commentsCount,createdAt,title 2>/dev/null)

if [ -n "$FRESH" ]; then
  COUNT=$(echo "$FRESH" | jq '[.[] | select(.commentsCount < 5)] | length')
  echo "[$(date -u)] Found $COUNT fresh low-competition Expensify issues" >> "$LOG"

  # Send macOS notification for fresh bounties
  if [ "$COUNT" -gt 0 ]; then
    TITLES=$(echo "$FRESH" | jq -r '[.[] | select(.commentsCount < 5)] | .[0:3] | .[].title' 2>/dev/null)
    osascript -e "display notification \"$COUNT fresh Expensify \$250 bounties!\" with title \"Bounty Alert\" sound name \"Glass\"" 2>/dev/null
    echo "[$(date -u)] Notified: $TITLES" >> "$LOG"
  fi
fi

echo "[$(date -u)] === Done ===" >> "$LOG"
