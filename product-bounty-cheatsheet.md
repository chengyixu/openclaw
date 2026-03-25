# Bounty Hunter Cheatsheet — Find and Win GitHub Bounties

Quick reference for finding and winning open-source GitHub bounties. Actionable only.

---

## WHERE TO FIND BOUNTIES (ranked by payout speed)

| Platform | URL | Typical Payout | Speed |
|----------|-----|---------------|-------|
| Algora | algora.io | $15–$500 | Fast (days) |
| IssueHunt | issuehunt.io | $50–$2,000 | Medium |
| Gitcoin | gitcoin.co | $100–$5,000 | Slow |
| Bountysource | bountysource.com | $10–$500 | Medium |
| GitHub Issues (manual) | github.com | $25–$300 | Fast |

## TOP ORGS WITH ACTIVE BOUNTIES

- **Expensify** — $250/issue, `HelpWanted` label — act within 30 min of posting
- **Cal.com** — $25–$200, `bounty` label
- **AsyncAPI** — $200, `bounty` label
- **tscircuit** — $30–$300, Algora-connected
- **Databuddy** — $15/issue, low competition

---

## HOW TO FIND BOUNTIES (CLI method)

```bash
# Search GitHub for bounty issues
gh search issues "bounty" --label="bounty" --state=open --limit=50 --json url,title,repository

# Filter by org
gh search issues "bounty" --owner=calcom --state=open

# Check Algora via API
curl -s "https://api.algora.io/api/v1/bounties?status=open&sort=amount_desc" | jq '.[] | {amount, title, url}'
```

---

## THE 30-MINUTE RULE (CRITICAL)

Expensify and many orgs assign bounties to the FIRST good proposal.

1. Set up GitHub notifications for orgs: `gh watch calcom/cal.com asyncapi/cli`
2. The moment an issue appears with `bounty` label — read, understand, propose immediately
3. Your proposal must be posted within 30 minutes or you'll lose it

---

## WINNING PROPOSAL TEMPLATE

```
**Root cause:** [one sentence — what's actually broken and why]

**Fix approach:**
1. [Step 1 — specific file/function]
2. [Step 2 — what you change]
3. [Step 3 — test/verify]

**Files affected:**
- `src/path/to/file.ts` — [what changes]

**Edge cases handled:**
- [edge case 1]
- [edge case 2]

I can have a PR ready within [X hours]. Happy to discuss.
```

---

## WHAT WINS PROPOSALS

- Be first (speed > quality for competitive issues)
- Name the EXACT file and line number with the bug
- Show you understand the root cause, not just the symptom
- Keep it under 200 words — maintainers skim
- Offer a realistic ETA

---

## WHAT LOSES PROPOSALS

- "I think I can..." (no confidence)
- Vague descriptions ("fix the bug in the auth module")
- Duplicating existing proposals without adding value
- Submitting to already-assigned issues (check first!)
- FinMind / sketchy repos — avoid bounty farms

---

## CHECKING IF ISSUE IS ASSIGNED

```bash
# Check if already assigned
gh issue view 12345 --repo calcom/cal.com --json assignees,comments

# Look for ProposalPolice bot comments (Expensify)
# If you see "Another proposal was submitted" — it's already taken
```

---

## FAST PR CHECKLIST

After your proposal is accepted:

- [ ] Fork the repo
- [ ] Create branch: `fix/issue-NNNN-short-description`
- [ ] Write the fix — minimal, surgical
- [ ] Add/update tests if the repo has them
- [ ] Run `npm test` / `yarn test` — must pass
- [ ] PR title: `fix: [short description] (#NNNN)`
- [ ] PR body: link the issue, describe the fix, show before/after if helpful
- [ ] Respond to review comments within 24h

---

## PLATFORMS TO SKIP

- **FinMind** — pays 10+ people for same bounty, most PRs never merged, AI code banned
- Repos with 0 stars and suspiciously large bounties
- Issues labeled `bounty` but no Algora/IssueHunt connection and no payment method listed

---

## AUTOMATING BOUNTY DISCOVERY

```bash
# Install ghbounty CLI (our own tool)
npm install -g ghbounty

# Scan multiple orgs
ghbounty scan calcom asyncapi tscircuit databuddy-analytics

# Set up daily cron
echo "0 9 * * * /usr/local/bin/ghbounty scan >> ~/.openclaw/bounty-monitor.log" | crontab -
```

---

## EXPECTED EARNINGS

| Strategy | Hours/week | Expected |
|----------|-----------|----------|
| Expensify only (fast trigger) | 10h | $250–$500 |
| Multi-platform (Algora + Cal.com) | 15h | $400–$800 |
| Full automation (ghbounty CLI) | 5h | $200–$600 |

Win rate improves significantly after 10+ proposals — you learn the patterns per org.
