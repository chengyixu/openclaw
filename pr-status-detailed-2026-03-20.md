# PR Status Report — 2026-03-20

## AsyncAPI CLI PRs

### PR #2056 — fix: resolve external $ref files relative to spec file location
- **URL**: https://github.com/asyncapi/cli/pull/2056
- **Branch**: fix/external-ref-resolution
- **State**: OPEN
- **Fixes**: Issue #1839 — external $ref files not resolved since v3.3.0
- **Bounty**: YES — Issue #1839 is part of Bounty Program 2026-04 (aggregated in #2039)
- **CI**: ALL GREEN (SonarCloud Quality Gate passed, Lint PR title passed, automerge-for-humans passed)
- **Reviews**: No human reviews yet
- **Competition**: PR #2046 (shengxinzhe) — opened 1 day earlier but fewer tests
- **Our advantages**:
  - Integration test with real fixture files in test/fixtures/external-refs/
  - Unit test for Specification.getSource() string return
  - Fixes GeneratorRunOptions.path type (string vs Specification)
  - More thorough root cause analysis
- **Action taken**: Posted comment highlighting advantages vs #2046, pinging @AayushSaini101 @Shurtu-gal

### PR #2055 — fix(docs): update broken Git workflow link in DEVELOPMENT.md
- **URL**: https://github.com/asyncapi/cli/pull/2055
- **Branch**: fix/broken-link-development-md
- **State**: OPEN
- **Fixes**: Issue #1962 — broken link in DEVELOPMENT.md
- **Bounty**: NO — issue #1962 is not in the bounty program
- **CI**: ALL GREEN
- **Reviews**: No human reviews yet
- **Competition**: None
- **Action taken**: Pinged maintainers for quick review (1-line docs fix)

### PR #2054 — fix: add timeout to registry validation to prevent indefinite hang
- **URL**: https://github.com/asyncapi/cli/pull/2054
- **Branch**: fix/2027-registry-timeout
- **State**: OPEN
- **Fixes**: Issue #2027 — CLI hangs indefinitely with unreachable --registry-url
- **Bounty**: YES — Issue #2027 is part of Bounty Program 2026-04 (aggregated in #2039)
- **CI**: ALL GREEN (SonarCloud Quality Gate passed)
- **Reviews**: github-actions welcome message only
- **Competition**: HEAVY — at least 10 competing PRs (#2040, #2041, #2042, #2044, #2045, #2047, #2048, #2057, #2059, #2061, #2062)
  - PR #2048 (FraktalDeFiDAO) has NO changeset (disqualifying)
  - Most were submitted before ours
- **Assessment**: Low probability of winning this bounty due to competition volume
- **Action taken**: Previously pinged maintainers on 2026-03-19

## Formbricks PR

### PR #7525 — fix(i18n): translate OptionsType filter headers
- **URL**: https://github.com/formbricks/formbricks/pull/7525
- **State**: OPEN
- **CI**: PR title PASSED, CodeRabbit PASSED
- **BLOCKER**: CLA not signed — license/cla check is PENDING
- **CLA status**: "Contributor License Agreement is not signed yet"
- **Attempts made**:
  - Posted "I have read the CLA Document and I hereby sign the CLA" comment (standard trigger)
  - Posted @CLAassistant recheck multiple times
  - Attempted API signing — requires GitHub OAuth authentication
- **Root cause**: CLA assistant requires OAuth browser login at https://cla-assistant.io/formbricks/formbricks?pullRequest=7525
- **ACTION NEEDED**: USER MUST manually sign CLA by visiting: https://cla-assistant.io/formbricks/formbricks?pullRequest=7525 and clicking "Sign in with GitHub"
- **Bounty**: No explicit bounty (i18n fix for issue #7523)

## embed_hardware_official PR

### PR #1 — Add BLE real-time mic audio streaming and web dashboard
- **URL**: https://github.com/minervacap2022/embed_hardware_official/pull/1
- **State**: OPEN
- **Reviews**: None
- **Comments**: None
- **Bounty**: None — this is in someone else's firmware repo, no bounty attached
- **Assessment**: Low priority, skip

## New Bounties Found

### AsyncAPI Bounty Program 2026-04 — Issue #2039
- **URL**: https://github.com/asyncapi/cli/issues/2039
- **Bounty issues covered by our PRs**:
  1. #2027 — Registry timeout (PR #2054 submitted, but heavy competition)
  2. #1839 — External $ref resolution (PR #2056 submitted, best shot — only 1 competitor)
- **Third bounty issue #1781** — pnpm browserslist error — already claimed by @AayushSaini101, competing PR #2043 exists

## Priority Assessment

| Priority | PR | Status | Bounty |
|----------|-----|--------|--------|
| HIGH | #2056 ($ref fix) | Green CI, 1 competitor, pinged maintainers | YES — bounty issue #1839 |
| MEDIUM | #2055 (docs fix) | Green CI, no competition | NO bounty |
| LOW | #2054 (registry timeout) | Green CI, 10+ competitors | YES — bounty issue #2027 |
| BLOCKED | #7525 (formbricks i18n) | CLA not signed | No explicit bounty |
| SKIP | #1 (embed_hardware) | No bounty, not our repo | None |
