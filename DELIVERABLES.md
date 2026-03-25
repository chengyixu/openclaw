# Deliverables Index — March 20, 2026

**Pipeline Summary:** 96 articles | 63 compiled tools | 30 npm published | 33 npm pending | 9 open PRs | 9 freelance profiles

---

## 1. OPEN PULL REQUESTS (9 total)

### Formbricks (2 PRs — blocked on CLA signature)
- **#7525** fix(i18n): translate OptionsType filter headers — [PR](https://github.com/formbricks/formbricks/pull/7525)
- **#7526** fix: prevent multi-language survey buttons from falling back to English — [PR](https://github.com/formbricks/formbricks/pull/7526)
- **BLOCKER:** Sign CLA at https://cla-assistant.io/formbricks/formbricks?pullRequest=7525

### AsyncAPI CLI (3 PRs)
- **#2056** fix: resolve external $ref files relative to spec file location — [PR](https://github.com/asyncapi/cli/pull/2056)
- **#2055** fix(docs): update broken Git workflow link in DEVELOPMENT.md — [PR](https://github.com/asyncapi/cli/pull/2055)
- **#2054** fix: add timeout to registry validation to prevent indefinite hang — [PR](https://github.com/asyncapi/cli/pull/2054)

### embed_hardware_official (3 PRs)
- **#3** BLE mic audio streaming full snapshot — [PR](https://github.com/minervacap2022/embed_hardware_official/pull/3)
- **#2** Downsample BLE mic audio 48kHz to 8kHz — [PR](https://github.com/minervacap2022/embed_hardware_official/pull/2)
- **#1** Add BLE real-time mic audio streaming and web dashboard — [PR](https://github.com/minervacap2022/embed_hardware_official/pull/1)

### pacering (1 PR)
- **#1** Add Claude GitHub Actions — [PR](https://github.com/chengyixu/pacering/pull/1)

---

## 2. UPWORK PROPOSALS (HIGHEST REVENUE PRIORITY)

- `~/.openclaw/upwork-proposals-ready.md` — 5 proposals ready to paste, targeting $500-$15,000 jobs
- `~/.openclaw/upwork-targets-2026-03-20.md` — Target job listings
- `~/.openclaw/upwork-jobs-snapshot.md` — Job search snapshot
- `~/.openclaw/upwork-search-snapshot.md` — Search results
- `~/.openclaw/upwork-snapshot.md` — Platform snapshot
- `~/.openclaw/upwork-after-cf.md` — Post-Cloudflare notes
- `~/.openclaw/upwork-after-cf2.md` — Post-Cloudflare notes (2)
- `~/.openclaw/upwork-search2.md` — Additional search results

---

## 3. npm PACKAGES

### Published (30 packages)
Already live on npm registry. Includes the original 5:
- `websnap-reader@1.0.1`
- `ghbounty@1.0.0`
- `devpitch@1.0.0`
- `pricemon@1.0.0`
- `repo-readme-gen@1.0.0`
Plus 25 more published from the March 19 session.

### Unpublished — Ready to Publish (33 packages with compiled dist/)
- `@chengyixu/api-mock-dev` (api-mock/)
- `apidoc-gen-cli` (apidoc/)
- `apispec-cli` (apispec/)
- `clitest-runner` (clitest/)
- `codestats-cli` (codestats/)
- `compose-viz-cli` (compose-viz/)
- `csvutil-cli` (csvutil/)
- `devenv-info-cli` (devenv/)
- `dockerutil-dev` (dockerutil/)
- `gitbranch-cli` (gitbranch/)
- `@chengyixu/gitclean-cli` (gitclean/)
- `gitlog-viz-cli` (gitlog-viz/)
- `gitpr-cli` (gitpr/)
- `gitstash-cli` (gitstash/)
- `hashfile-cli` (hashfile/)
- `@chengyixu/httpstat-cli` (httpstat/)
- `license-checker-tool` (license-checker/)
- `mdlint-cli` (mdlint/)
- `ncheck-cli` (ncheck/)
- `nodeinfo-cli` (nodeinfo/)
- `npmaudit-cli` (npmaudit/)
- `@chengyixu/npmdeps-dev` (npmdeps/)
- `npminit-cli` (npminit/)
- `npmpkg-cli` (npmpkg/)
- `pkgsize-cli` (pkgsize/)
- `procmon-cli` (procmon/)
- `projinit-cli` (projinit/)
- `semver-check-cli` (semver-check/)
- `@chengyixu/tokcount-cli` (tokcount/)
- `tscheck-cli` (tscheck/)
- `tsconfig-init-cli` (tsconfig-init/)
- `tsgen-cli` (tsgen/)
- `yamlcheck-cli` (yamlcheck/)

**Publish command:**
```bash
cd ~/.openclaw && for d in api-mock apidoc apispec clitest codestats compose-viz csvutil devenv dockerutil gitbranch gitclean gitlog-viz gitpr gitstash hashfile httpstat license-checker mdlint ncheck nodeinfo npmaudit npmdeps npminit npmpkg pkgsize procmon projinit semver-check tokcount tscheck tsconfig-init tsgen yamlcheck; do (cd "$d" && npm publish --access public 2>&1 | tail -1); done
```

---

## 4. ARTICLES (96 total)

All stored at `~/.openclaw/article-*.md`. Topics by category:

### AI & Automation (6)
- ai-50-tools-one-day, ai-agents-money, ai-agents-workflow, ai-bounty-hunting, ai-cli-tools, bounty-automation

### CLI Architecture & Best Practices (22)
- cli-ai-integration, cli-analytics, cli-architecture, cli-distribution, cli-distribution-guide, cli-documentation, cli-dx-checklist, cli-ecosystem-2026, cli-error-handling, cli-masterclass, cli-migration-guide, cli-monetization, cli-monetization-experiment, cli-monitoring, cli-performance, cli-performance-guide, cli-plugin-system, cli-plugins, cli-scaffolding, cli-security, cli-testing, cli-ux-rules

### CLI Tutorials & How-Tos (14)
- api-client-cli, api-testing-cli, browser-automation, child-process, config-files-cli, config-parsing, cross-platform-cli, debug-cli, debugging-cli, error-handling-cli, interactive-cli, terminal-colors, terminal-dashboard, unix-philosophy-cli

### npm & Publishing (10)
- 0-to-60-npm, 50-npm-packages, npm-checklist, npm-naming, npm-publish-guide, npm-scripts-patterns, npm-security, npm-tools, zero-to-npm, complete-cli-guide-2026

### Tool Roundups & Showcases (10)
- 10-cli-tools-build, 30-cli-tools, 5-cli-tools, 5-quick-cli-tools, 54-tools-ranked, cicd-cli-tools, devtools-market, galaxy-streams-cli, warpspeed-open, real-developer-income

### Language/Runtime Specific (8)
- bun-vs-node-cli, deno-cli-tools, esm-cjs-cli, typescript-cli-patterns, typescript-cli-tips, ts-cli-starter, node-streams-cli, nodejs-streams-deep

### Specific Tool Articles (16)
- ast-code-review, chrome-extensions, docker-compose-viz, envcheck, github-actions-cli, github-analytics, gitignore-gen, graphql-cli, licensegen, mcp-cli, monorepo-cli, pkgjson, readme-score, repocard, strapi-cli, urlmeta

### Web & Performance (5)
- web-perf-cli, websocket-debugger, websnap-reader, zero-config-env-scanner, semantic-versioning-cli

### Other (5)
- building-in-public-session, cli-wasm, dependency-audit, logparse, open-source-income

### Dev.to Snapshot
- `~/.openclaw/devto-snapshot.md` — Dev.to publishing status

---

## 5. FREELANCE PLATFORM PROFILES (9 files)

All stored at `~/.openclaw/applications/`:
- `arc-dev-jobs-scan.md` — Arc.dev job targets
- `arc-dev-profile.md` — Arc.dev developer profile
- `contra-profile.md` — Contra freelancer profile
- `draft-dev-application.md` — Draft.dev writer application
- `fiverr-gigs.md` — Fiverr gig listings
- `freelancer-proposals.md` — Freelancer.com proposals
- `honeybadger-application.md` — Honeybadger writer application
- `honeybadger-pitch.md` — Honeybadger article pitch
- `peopleperhour-profile.md` — PeoplePerHour profile

---

## 6. GUMROAD STORE

- URL: https://chengyi3.gumroad.com
- **BLOCKER:** Bank account (TD Bank **** 0471) not connected
- Connect at: https://gumroad.com/settings/payments
- Once connected, list compiled tools as paid products

---

## 7. REVENUE STATUS

- File: `~/.openclaw/revenue.json`
- Total earned to date: $0
- Target: $30,000
- All Expensify bounty proposals: LOST (too slow, duplicates, assigned to others)
- AsyncAPI/Formbricks PRs: PENDING review

---

## 8. KEY FILES INDEX

| File | Purpose |
|------|---------|
| `~/.openclaw/revenue.json` | Revenue pipeline tracker |
| `~/.openclaw/bounty-monitor.log` | Bounty alert log |
| `~/.openclaw/DELIVERABLES.md` | This file |
| `~/.openclaw/upwork-proposals-ready.md` | Ready-to-submit Upwork proposals |
| `~/.openclaw/upwork-targets-2026-03-20.md` | Target Upwork jobs |
| `~/.openclaw/devto-snapshot.md` | Dev.to publishing status |
| `~/.openclaw/applications/` | Freelance platform profiles (9 files) |
| `~/.openclaw/article-*.md` | 96 written articles |
| `~/.openclaw/*/dist/` | 63 compiled CLI tools |

---

## PRIORITY ACTION ORDER

1. **Sign Formbricks CLA** — unblocks 2 PRs immediately
2. **Submit Upwork proposals** — highest revenue potential ($500-$15K per job)
3. **Publish 33 remaining npm packages** — run the publish command above
4. **Connect Gumroad bank** — enables product sales
5. **Monitor AsyncAPI PRs** — respond to reviewer feedback
6. **Publish articles to Dev.to** — free traffic, builds portfolio
7. **Submit Smashing Magazine pitches** — only viable paid article outlet
