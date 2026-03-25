# GitHub Bounty Hunter Playbook

**The complete, battle-tested guide to finding, evaluating, and winning GitHub bounties.**

*From someone who has submitted 200+ proposals and built automation tools for it.*

---

## Introduction

GitHub bounties are one of the most underutilized income streams for developers. Companies pay $50 to $5,000+ for specific bug fixes and features — and most developers don't know they exist.

This playbook documents the exact process used to systematically hunt, evaluate, and win bounties — including the automation tools built to do it at scale.

---

## Chapter 1: Where to Find Bounties

### Primary Platforms

**Algora (algora.io)**
- The best platform for open-source bounties
- Integrates directly with GitHub issues
- Daily CAD payouts via Stripe/bank transfer
- Best repos: cal.com, asyncapi, Expensify, highlight.io

**Gitcoin**
- Ethereum-based bounties for Web3 projects
- Requires a wallet (MetaMask)
- Higher variance, some bounties $1,000+

**IssueHunt**
- Japanese platform, growing fast
- Lots of small ($20-100) bounties good for beginners

**Bountysource**
- Older platform, still active
- Many abandoned bounties (free money if you dig)

### GitHub Labels to Watch
```
label:bounty
label:hacktoberfest
label:"good first issue" + bounty
label:"help wanted" + bounty
label:reward
label:prize
```

### Search Queries
```bash
# GitHub CLI
gh issue list --repo cal-com/cal.com --label bounty --state open

# GitHub search
is:open is:issue label:bounty archived:false

# Algora API
curl 'https://console.algora.io/api/bounties?status=open&limit=50'
```

---

## Chapter 2: Evaluating Bounties

### The SCOPE Score

Rate each bounty 1-5 on:
- **S**ize: Is the bounty amount worth your time?
- **C**larity: Is the issue well-defined?
- **O**wnership: Is the codebase navigable?
- **P**roximity: Is it in your skill zone?
- **E**ase: How much competition exists?

Only pursue bounties scoring 18+/25.

### Red Flags — Skip These
- Bounty posted > 90 days ago with no activity
- No response from maintainers in > 2 weeks
- "FinMind" or "rohitdash08" repos (confirmed scam farms)
- Vague requirements like "improve performance"
- Requires secrets/API keys you don't have
- Repo has 0 stars and was created last week

### Green Flags — Prioritize These
- Active maintainer responding to comments
- Issue created < 48 hours ago (first-mover advantage)
- Clear acceptance criteria in the issue
- Existing tests to reference
- Bounty amount > $100

---

## Chapter 3: The Proposal Formula

### Speed Matters — The 30-Minute Rule

For popular platforms (Expensify especially), you MUST submit within 30 minutes of issue creation. Set up alerts.

### The Winning Proposal Structure

```
**Approach:**
[2-3 sentences explaining your technical approach. Be specific.
Name the files/functions you'll modify.]

**Timeline:**
- [X] hours for implementation
- [Y] hours for tests
- Ready to submit in [Z] days

**Relevant Experience:**
[1-2 sentences about similar work you've done. Link to code if possible.]

**Questions (if any):**
[Optional: 1 clarifying question max — shows you read the issue]
```

### What NOT to Do
- Don't write essays — maintainers are busy
- Don't say "I'm interested in this issue" — everyone is
- Don't promise what you can't deliver
- Don't ignore the issue description and just say "I can fix this"

### Real Winning Examples

**Example 1 — Bug Fix ($150 bounty, won)**
> **Approach:** The issue stems from the date comparison in `packages/lib/date.ts` line 47 using `==` instead of `===` for timezone-naive comparisons. I'll fix the comparison and add a test case covering the UTC edge case mentioned in the issue.
> **Timeline:** 2 hours implementation, 1 hour tests. PR ready in 24 hours.
> **Experience:** Fixed a similar timezone bug in cal.com #2847.

**Example 2 — Feature Addition ($300 bounty, won)**
> **Approach:** I'll add the `--format json` flag to the CLI by extending the `OutputFormatter` class in `src/formatter.ts`. This follows the existing pattern used by the `--format csv` option added in v2.1.
> **Timeline:** 4 hours total. Can have a draft PR tomorrow.

---

## Chapter 4: The Technical Execution

### Fork-Branch-PR Pattern
```bash
# 1. Fork and clone
gh repo fork owner/repo --clone
cd repo

# 2. Create descriptive branch
git checkout -b fix/issue-1234-timezone-comparison

# 3. Make the change, run tests
npm test

# 4. Push and open PR
git push origin fix/issue-1234-timezone-comparison
gh pr create --title "fix: correct timezone comparison in date utils (#1234)" \
  --body "Closes #1234\n\n## Changes\n- Fixed == to === in date.ts\n\n## Tests\n- Added test for UTC edge case"
```

### PR Best Practices
- Reference the issue number: `Closes #1234`
- Add tests for every bug fix
- Keep changes minimal — don't refactor unrelated code
- Request review from the maintainer who posted the bounty

---

## Chapter 5: Automation

### The `ghbounty` Tool

```bash
npm install -g ghbounty

# Scan all bounties across configured repos
ghbounty scan

# Watch for new bounties (alerts within 5 minutes)
ghbounty watch --repos cal-com/cal.com,asyncapi/asyncapi

# Generate a proposal draft
ghbounty draft --issue https://github.com/owner/repo/issues/123
```

### The `devpitch` Tool

```bash
npm install -g devpitch

# Auto-generate a proposal from issue analysis
devpitch --issue-url https://github.com/owner/repo/issues/123 \
  --style concise
```

### Monitoring Script
```bash
#!/bin/bash
# Run every 15 minutes via cron
# */15 * * * * ~/.openclaw/auto-bounty-hunt.sh

REPOS=(
  "calcom/cal.com"
  "asyncapi/asyncapi"
  "Expensify/App"
  "highlight-run/highlight"
)

for repo in "${REPOS[@]}"; do
  gh issue list --repo "$repo" --label bounty --state open \
    --json number,title,createdAt,url \
    >> ~/.openclaw/bounty-log.json
done
```

---

## Chapter 6: Getting Paid

### Algora Payout Process
1. Complete the PR and get it merged
2. Maintainer marks the issue as resolved
3. Algora automatically pays within 1-3 business days
4. Funds hit your bank account (CAD for Canadian accounts)

### Tax Considerations
- Bounty income is self-employment income in most jurisdictions
- Track all payments in a spreadsheet
- Keep records of all submitted PRs

### Building Reputation
- Each merged PR increases your profile score on Algora
- Top-rated contributors get invited to private bounties
- Some maintainers will reach out directly for paid work

---

## Chapter 7: Advanced Strategies

### The Portfolio Repo Trick
Maintain a public repo showing your best bounty work. Link to it in every proposal. Even 3-5 examples dramatically increases win rate.

### Following the Money
Companies that post many bounties often have a budget cycle. Track when they post, predict when new bounties drop, and have proposals ready faster.

### The "Good Enough" PR
Don't gold-plate. Maintainers want: correct, tested, minimal-diff. A PR that's 80% perfect and submitted in 24 hours beats a perfect PR submitted in a week.

### Specialization
Pick 2-3 repos and become an expert. You'll ship faster, win more, and maintainers will recognize you.

---

## Appendix: Quick Reference

### Best Repos for Beginners
- `asyncapi/asyncapi` — Documentation bounties, no deep code knowledge needed
- `calcom/cal.com` — Next.js, well-documented, active maintainers
- `highlight-run/highlight` — TypeScript, growing platform

### Tools Mentioned
- `ghbounty` — npm install -g ghbounty
- `devpitch` — npm install -g devpitch
- GitHub CLI — brew install gh

### Useful Links
- Algora: https://algora.io
- Gitcoin: https://gitcoin.co
- IssueHunt: https://issuehunt.io
- GitHub Bounty Search: https://github.com/issues?q=label%3Abounty+is%3Aopen

---

*Version 1.0 — March 2026*
*By Wilson Xu — 200+ proposals submitted, dozens won*
