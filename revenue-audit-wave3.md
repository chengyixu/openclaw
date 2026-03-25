# Revenue Pipeline Audit — Wave 3
**Date:** 2026-03-20T15:42:18Z
**Auditor:** Claude (autonomous agent)

---

## Summary

| Metric | Count | Notes |
|--------|-------|-------|
| Articles on disk | **202** | `ls ~/.openclaw/article-*.md \| wc -l` |
| npm packages live (npm registry) | **20** | Confirmed via `npm search chengyixu` |
| npm packages confirmed in last session audit | **34** | Includes @chengyixu/* scoped + unscoped |
| npm tools built (not yet published) | **~29** | From last session audit |
| Dev.to articles published | **66** | dev.to/chengyixu |
| Hashnode articles published | **92** | wilsonxudev.hashnode.dev |
| Smashing Magazine pitches submitted | **19** | Via Netlify Forms (HTTP 200) |
| SitePoint pitches submitted | **24** | Via NoteForm API (paused program) |
| Bounty proposals submitted total | **22** | Expensify, AsyncAPI, cal.com, tscircuit, twenty-crm |
| Bounties lost | **11** | Expensify: all ProposalPolice'd or assigned to others |
| Bounties active/pending | **11** | AsyncAPI PRs, cal.com, tscircuit, formbricks |
| Open PRs | **5** | asyncapi (#2054/2055/2056), formbricks (#7525/7526) |
| Gumroad products | **5** | 0 sales |
| Total revenue earned | **$0** | Pipeline active, no conversions yet |

---

## Article Breakdown

### Smashing Magazine (primary paid target — $250-400/article)
- **19 pitches submitted** (15 on 2026-03-19, 4 on 2026-03-20)
- Status: NO RESPONSE — typical response time is 2-6 weeks
- 2 confirmed-format articles: `article-smashing-cli-zero-config.md`, `article-smashing-container-queries.md`

### SitePoint (24 pitches submitted — program PAUSED, $0 realistic)
- Submitted via NoteForm API (`api.noteforms.com/forms/writers-fkjqii/answer`)
- SitePoint has paused paid articles — confirmed as of 2026-03-20

### Dev.to (66 articles — free platform, traffic/authority)
- 99 total views, 24 reactions
- Top post: "Turn Any Website Into CLI API" (3 reactions)

### Hashnode (92 articles — free platform, traffic/authority)
- Published 2026-03-20: 56 articles in one session

### Articles on Disk (202 total)
- Covers: Node.js internals, CLI tools, npm ecosystem, AI agents, TypeScript patterns
- 1 pending submission: `article-api-testing-cli.md`

---

## npm Tools

### Confirmed Live on Registry (npm search result — 20 packages today)
| Package | Version |
|---------|---------|
| @chengyixu/gitpulse | 1.0.1 |
| @chengyixu/jsondiff | 1.0.0 |
| @chengyixu/apispec-cli | 1.0.0 |
| @chengyixu/json-diff | 1.1.0 |
| ghprofile-stats | 1.2.0 |
| @chengyixu/api-health | 1.0.0 |
| @chengyixu/npmdeps-cli | 1.0.0 |
| @chengyixu/commitviz-cli | 1.0.0 |
| @chengyixu/depcheck-ai | 1.0.0 |
| @chengyixu/envcheck-cli | 1.0.0 |
| @chengyixu/changelog-gen-cli | 1.0.0 |
| @chengyixu/compose-viz-cli | 1.0.0 |
| @chengyixu/scaffold | 1.0.0 |
| @chengyixu/dotenv-vault-cli | 1.0.0 |
| @chengyixu/csvutil-cli | 1.0.0 |
| @chengyixu/filewatch-cli | 1.0.0 |
| @chengyixu/clitest-runner | 1.0.0 |
| websnap-reader | 1.0.1 |
| urlmeta-cli | 1.0.0 |
| @chengyixu/hashfile-cli | 1.0.0 |

**Note:** Previous session audit showed 34 confirmed. npm search is paginated/limited — 20 is the search API return cap. The 34-count from direct registry checks (last audit) is more reliable.

**Downloads:** All near-zero (packages too new, <72h on registry for download indexing).

### Tools Pending Publish (~29)
Includes: perfwatch-cli, logstream-cli, portscan-cli, bountywatch-cli, badge-gen-cli, devstats-cli, gitstats-cli, and ~22 others built with dist/ or needing build step.

---

## Bounty Pipeline

### Active/Pending Proposals
| Issue | Bounty | Status |
|-------|--------|--------|
| AsyncAPI CLI #2054 | $200 | PR OPEN, 5/7 CI checks pass, no reviewer |
| AsyncAPI CLI #2055 | $0 | PR OPEN, docs fix |
| AsyncAPI CLI #2056 | $0 | PR OPEN, external $ref fix |
| Formbricks #7525 | $0 | PR OPEN — CLA NOT SIGNED (blocker) |
| Formbricks #7526 | $0 | PR OPEN — CLA NOT SIGNED (blocker) |
| tscircuit/core (x3) | $400 | Proposals submitted — highly competitive |
| cal.com (x2 confirmed) | $450 | #7370 confirmed; 3 others not visible |

**Blocker:** Sign Formbricks CLA at https://cla-assistant.io/formbricks/formbricks?pullRequest=7525

### Lost Proposals (11)
- Expensify: All 11 bounties lost (too slow — 30 min window, or ProposalPolice'd as duplicate)
- Root cause: Expensify requires proposals within 30 minutes of issue creation

### New Platforms Discovered (2026-03-20)
- **WarpSpeed Open** (warpspeedopen.org) — $330-825/bounty, TypeScript/React Native, CA eligible
- **Opire** (opire.dev) — 4% fee, Stripe payout, any tech
- **IssueHunt** (issuehunt.io) — crypto/fiat, Remotion $6.9K, Ant Design $6.2K
- **boss.dev** — bounties on GitHub issues, automatic on close
- **Galaxy Community Writers** — $60/article via GitHub Sponsors (proposal submitted #68)

---

## Open PRs (5 total)

| PR | Repo | Bounty | Status | Blocker |
|----|------|--------|--------|---------|
| #2054 | asyncapi/cli | $200 | 5/7 CI, no reviewer | competing PRs |
| #2055 | asyncapi/cli | $0 | 5/7 CI, no reviewer | none |
| #2056 | asyncapi/cli | $0 | passing, no reviewer | none |
| #7525 | formbricks/formbricks | $0 | passing, CLA blocked | sign CLA |
| #7526 | formbricks/formbricks | $0 | passing, CLA blocked | sign CLA |

---

## Pipeline Value

| Scenario | Value |
|----------|-------|
| Articles (19 Smashing, low $200 each) | $3,800 |
| Articles (19 Smashing, high $400 each) | $7,600 |
| Bounties active (11, low $100 avg) | $1,100 |
| Bounties active (11, high $300 avg) | $3,300 |
| Upwork (Maritend pending) | $540 |
| **TOTAL LOW** | **$5,440** |
| **TOTAL HIGH** | **$11,440** |
| Cloud credits applied | $0 |
| Canadian grants | $0 |
| **Total earned to date** | **$0** |

---

## Priority Actions

1. **Sign Formbricks CLA** — unblocks 2 open PRs
2. **Submit to WarpSpeed Open** — $330-825/bounty, TypeScript match, Canada eligible
3. **Publish 29 pending npm tools** — rate-limit batch overnight
4. **Ping AsyncAPI maintainers** on #2054/2055/2056 (zero reviewer engagement)
5. **Re-submit Cal.com proposals** for #5756/$200, #1985/$50, #16378/$200 (3 not confirmed visible)
6. **Submit article-api-testing-cli.md** (1 article on disk, pending submission)
7. **Apply to Galaxy Community Writers** for additional $60 articles
8. **Explore IssueHunt** — Remotion and Ant Design have significant funded issues

---

## Channel Status

| Channel | Status | Revenue |
|---------|--------|---------|
| Algora | Connected, TD Bank **** 0471 | $0 |
| npm | 20-34 tools live | $0 downloads |
| Gumroad | 5 products live | $0 sales |
| Dev.to | 66 articles | $0 (free) |
| Hashnode | 92 articles | $0 (free) |
| Smashing Magazine | 19 pitches pending | $0 (no response) |
| SitePoint | 24 pitches (program paused) | $0 |
| Upwork | 1 proposal (Maritend, $540) | $0 confirmed |
| GitHub PRs | 5 open | $0 confirmed |
| Bounties | 11 active | $0 confirmed |
