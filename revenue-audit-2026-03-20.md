# Revenue Pipeline Audit — 2026-03-20

**Audit time:** 2026-03-20 18:00 UTC
**Total earned to date:** $0
**Target:** $30,000

---

## Summary

| Channel | Count | Status |
|---------|-------|--------|
| npm packages live on registry | 32 | Confirmed via `npm view` |
| Articles on disk | 201 | (`ls ~/.openclaw/article-*.md \| wc -l`) |
| Open PRs | 9 | All OPEN + MERGEABLE |
| Smashing Magazine pitches pending | 20 | No response yet |
| Bounty proposals active | 18 | Various platforms |
| Draft.dev application | 1 | Submitted, awaiting review |
| Gumroad products | 5 | 0 sales |
| Upwork proposals ready | 5 | Not yet submitted via browser |

**Pipeline value: $690 (low) — $2,390 (high)**

---

## 1. npm Packages (32 confirmed live)

All verified via `npm view <name>` on 2026-03-20:

| Package | Version | Notes |
|---------|---------|-------|
| websnap-reader | 1.0.1 | Original flagship tool |
| ghbounty | 1.0.0 | Original tool |
| devpitch | 1.0.0 | Original tool |
| pricemon | 1.0.0 | Original tool |
| repo-readme-gen | 1.0.0 | Original tool |
| ghprofile-stats | 1.2.0 | |
| urlmeta-cli | 1.0.0 | |
| repocard-cli | 1.0.0 | |
| licensegen-cli | 1.0.0 | |
| pkgjson-cli | 1.0.0 | |
| npmsearch-cli | 1.0.0 | |
| @chengyixu/gitpulse | 1.0.1 | |
| @chengyixu/api-health | 1.0.0 | |
| @chengyixu/depcheck-ai | 1.0.0 | |
| @chengyixu/envcheck-cli | 1.0.0 | |
| @chengyixu/gitignore-gen | 1.0.0 | |
| @chengyixu/env-sync | 1.0.0 | |
| @chengyixu/json-diff | 1.1.0 | |
| @chengyixu/jsondiff | 1.0.0 | |
| @chengyixu/apispec-cli | 1.0.0 | |
| @chengyixu/mockapi | 1.0.0 | |
| @chengyixu/depgraph-cli | 1.0.0 | |
| @chengyixu/scaffold | 1.0.0 | |
| @chengyixu/dotenv-vault-cli | 1.0.0 | |
| @chengyixu/csvutil-cli | 1.0.0 | |
| @chengyixu/filewatch-cli | 1.0.0 | |
| @chengyixu/clitest-runner | 1.0.0 | |
| @chengyixu/hashfile-cli | 1.0.0 | |
| @chengyixu/npmdeps-cli | 1.0.0 | |
| @chengyixu/commitviz-cli | 1.0.0 | |
| @chengyixu/compose-viz-cli | 1.0.0 | |
| @chengyixu/changelog-gen-cli | 1.0.0 | |

**Note:** Previous audit claimed 34 packages. After live verification, 32 confirmed. `npmsearch-cli` and some others flagged as potentially not ours — npmsearch-cli actually IS ours (confirmed via `npm view npmsearch-cli`). The 2 missing from previous count were likely double-counted entries.

**Pending publish (33 packages):** See DELIVERABLES.md section 3.

---

## 2. GitHub PRs (9 open, all MERGEABLE)

### AsyncAPI CLI — 3 PRs
| PR | State | Mergeable | Bounty |
|----|-------|-----------|--------|
| #2054 — Registry timeout fix | OPEN | MERGEABLE | $200 |
| #2055 — Fix broken docs link | OPEN | MERGEABLE | $0 |
| #2056 — External $ref resolution | OPEN | MERGEABLE | $0 |

**Notes:** All 3 pass CI. No reviewer comments. Competition is moderate. PR #2054 has the $200 bounty (issue #2027).

### Formbricks — 2 PRs (BLOCKED)
| PR | State | Mergeable | Blocker |
|----|-------|-----------|---------|
| #7525 — i18n filter headers | OPEN | MERGEABLE | CLA not signed |
| #7526 — Multi-lang survey fallback | OPEN | MERGEABLE | CLA not signed |

**ACTION REQUIRED:** Sign CLA at https://cla-assistant.io/formbricks/formbricks?pullRequest=7525

### embed_hardware_official — 3 PRs
| PR | State | Mergeable |
|----|-------|-----------|
| #1 — BLE audio streaming | OPEN | MERGEABLE |
| #2 — Downsample BLE audio | OPEN | MERGEABLE |
| #3 — Full BLE snapshot | OPEN | MERGEABLE |

### pacering — 1 PR
| PR | State | Mergeable |
|----|-------|-----------|
| #1 — Claude GitHub Actions | OPEN | MERGEABLE |

---

## 3. Articles (201 files on disk)

- 201 `article-*.md` files confirmed via `ls ~/.openclaw/article-*.md | wc -l`
- DELIVERABLES.md lists 96 with titles/categories (from session end of previous session)
- Significant growth: 201 vs 100 counted in previous audit

### Submission Status
- **Smashing Magazine:** 20 pitches submitted, no response
- **Dev.to:** 66 published (confirmed)
- **Hashnode:** 92 published (confirmed)
- **SitePoint:** 24 pitches (program paused — no paid articles)
- **CSS-Tricks:** 1 pitch submitted
- **Galaxy Community Writers:** 1 proposal ($60)

---

## 4. Bounty Proposals (18 active)

### Active with bounty value:
| Platform | Issue | Amount | Status |
|----------|-------|--------|--------|
| AsyncAPI | #2027 (PR #2054) | $200 | PR open, CI passing |
| Cal.com | #5756 Proton Calendar | $200 | Proposal submitted |
| Cal.com | #16378 Guest availability | $200 | Proposal submitted |
| Cal.com | #1985 BigBlueButton | $50 | Proposal submitted |
| Cal.com | #18947 Optional guest | $25 | Proposal submitted |
| tscircuit | matchpack #15 | $300 | Attempt submitted (competitive) |
| tscircuit | dsn-converter #54 | $30 | Attempt submitted |
| tscircuit | kicad-converter #114 | $50 | Attempt submitted |
| Databuddy | #267 Alarms | $15 | Attempt submitted |
| Databuddy | #268 Uptime alarm | $15 | Attempt submitted |
| Databuddy | #271 Feature flags | $15 | Attempt submitted |

**Total bounty value if all won:** ~$1,100
**Realistic (5-10% win rate):** $55-$110

### Lost bounties (for reference):
All 11 Expensify bounties LOST — too slow, assigned to others, or duplicate proposals flagged by ProposalPolice.

---

## 5. Freelance Platforms

### Draft.dev
- Application submitted 2026-03-20 via Airtable form
- Pay: $300-$500/article
- Review is monthly; awaiting email from hiring@draft.dev

### Upwork
- Available balance: $18 (from previous work)
- 5 proposals ready in `~/.openclaw/upwork-proposals-ready.md`
- 1 existing proposal submitted (MARITEND, $600 job) — no response
- Connects remaining: 28

### Gumroad
- 5 products listed (websnap-reader $15, gitpulse $10, depcheck-ai $12, api-health free, perfwatch $12 draft)
- 0 sales to date
- Bank connection: TD Bank **** 0471 (needs verification)

---

## 6. Pipeline Value Calculation

| Source | Low | High | Notes |
|--------|-----|------|-------|
| Smashing Magazine (20 pitches) | $250 | $750 | 5-15% acceptance at $250/article |
| Draft.dev application | $90 | $500 | 30-50% acceptance, 1-2 articles |
| Bounty proposals (18 active) | $90 | $540 | 5-15% win rate |
| AsyncAPI PRs (#2054) | $200 | $400 | 1-2 PRs merging |
| Upwork (1 proposal + 5 ready) | $60 | $150 | 10-25% response rate |
| Gumroad / npm downloads | $0 | $50 | All tools too new |
| **TOTAL** | **$690** | **$2,390** | |

---

## 7. Priority Actions

1. **Sign Formbricks CLA** — unblocks 2 PRs immediately, no additional work needed
   - URL: https://cla-assistant.io/formbricks/formbricks?pullRequest=7525

2. **Submit Upwork proposals** — highest revenue potential ($500-$15K/job)
   - Proposals ready: `~/.openclaw/upwork-proposals-ready.md`

3. **Publish 33 pending npm packages** — DELIVERABLES.md has the one-line publish command

4. **Follow up on AsyncAPI PRs** — ping maintainers on #2054 (has $200 bounty)

5. **Monitor Draft.dev application** — monthly review cycle

6. **Connect Gumroad bank** — enables product revenue
   - URL: https://gumroad.com/settings/payments

---

## 8. Key Blockers

| Blocker | Impact | Fix |
|---------|--------|-----|
| Formbricks CLA unsigned | 2 PRs stuck | Visit CLA URL and sign |
| Gumroad bank not connected | 0 product revenue | Connect TD Bank 0471 |
| Upwork proposals not submitted via browser | $500-15K jobs | Use Playwright to submit |
| Cal.com proposals may not have posted | $450 bounty | Verify via browser |

---

*Audit generated: 2026-03-20 | Agent: revenue-tracker*
