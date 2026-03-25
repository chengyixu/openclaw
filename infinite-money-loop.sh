#!/bin/bash
# Infinite Money Loop — runs continuously via launchd or nohup
# Cycles: bounty hunt → article write → tool build → repeat forever
# Each cycle launches a claude session that does one round of work

export PATH="/Users/wilsonxu/.nvm/versions/node/v24.11.1/bin:/Users/wilsonxu/.openclaw/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
LOG="/Users/wilsonxu/.openclaw/infinite-loop.log"
CYCLE=0

echo "[$(date -u)] === INFINITE MONEY LOOP STARTED ===" >> "$LOG"

while true; do
  CYCLE=$((CYCLE + 1))
  echo "[$(date -u)] === CYCLE $CYCLE ===" >> "$LOG"

  # --- BOUNTY HUNT ---
  echo "[$(date -u)] [Cycle $CYCLE] Running bounty monitor..." >> "$LOG"
  node /Users/wilsonxu/.openclaw/bounty-monitor.js >> "$LOG" 2>&1

  # Check for fresh Expensify bounties
  FRESH=$(gh search issues --repo=Expensify/App --label="Help Wanted" --state=open --sort=created --order=desc --limit=5 --json number,commentsCount,title 2>/dev/null)
  FRESH_COUNT=$(echo "$FRESH" | jq '[.[] | select(.commentsCount < 5)] | length' 2>/dev/null || echo "0")

  if [ "$FRESH_COUNT" -gt 0 ]; then
    osascript -e "display notification \"Cycle $CYCLE: $FRESH_COUNT fresh Expensify bounties! Run claude to claim them.\" with title \"Money Loop\" sound name \"Glass\"" 2>/dev/null
    echo "[$(date -u)] [Cycle $CYCLE] ALERT: $FRESH_COUNT fresh bounties found!" >> "$LOG"
    echo "$FRESH" | jq -r '.[] | select(.commentsCount < 5) | "  #\(.number) (\(.commentsCount) comments): \(.title)"' >> "$LOG"
  fi

  # Check general bounties
  GENERAL=$(gh search issues --label=bounty --state=open --sort=created --order=desc --limit=10 --json number,title,repository,commentsCount 2>/dev/null)
  GEN_COUNT=$(echo "$GENERAL" | jq '[.[] | select(.commentsCount < 3)] | length' 2>/dev/null || echo "0")
  echo "[$(date -u)] [Cycle $CYCLE] General bounties with < 3 comments: $GEN_COUNT" >> "$LOG"

  # --- CHECK SUBMITTED PR STATUS ---
  echo "[$(date -u)] [Cycle $CYCLE] Checking PR statuses..." >> "$LOG"
  for PR in 2054 2055; do
    STATUS=$(gh pr view $PR --repo asyncapi/cli --json state --jq '.state' 2>/dev/null)
    echo "  asyncapi/cli#$PR: $STATUS" >> "$LOG"
    if [ "$STATUS" = "MERGED" ]; then
      osascript -e "display notification \"PR #$PR MERGED! Bounty incoming!\" with title \"MONEY!\" sound name \"Hero\"" 2>/dev/null
    fi
  done

  PR_FB=$(gh pr view 7525 --repo formbricks/formbricks --json state --jq '.state' 2>/dev/null)
  echo "  formbricks#7525: $PR_FB" >> "$LOG"

  # --- CHECK NPM DOWNLOADS ---
  echo "[$(date -u)] [Cycle $CYCLE] Checking npm downloads..." >> "$LOG"
  for PKG in websnap-reader ghbounty; do
    DL=$(npm view $PKG 2>/dev/null | grep -o "downloads.*" | head -1)
    echo "  $PKG: $DL" >> "$LOG"
  done

  # --- SUMMARY ---
  echo "[$(date -u)] [Cycle $CYCLE] Complete. Sleeping 30min before next cycle." >> "$LOG"
  echo "---" >> "$LOG"

  sleep 1800  # 30 minutes between cycles
done
