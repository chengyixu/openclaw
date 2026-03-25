# Bounty Solution: Expensify/App #85632 ($250)

## Target Bounty

- **Issue**: [$250] "We'd hate to see you go!" reason field is not mandatory when closing an account
- **URL**: https://github.com/Expensify/App/issues/85632
- **Repository**: Expensify/App (4,755 stars, TypeScript/React Native)
- **Bounty Amount**: $250 USD (paid via Upwork)
- **Created**: 2026-03-18
- **Status**: Open, Help Wanted

## Problem

When navigating to Account > Security > Close Account, the user can proceed with
closing their account without entering anything in the "We'd hate to see you go!"
reason field. No validation error is shown and no feedback is collected.

## Root Cause

In `src/pages/settings/Security/CloseAccountPage.tsx`, the `validate` function only
lists `'phoneOrEmail'` as a required field when calling `getFieldRequiredErrors`:

```typescript
const errors = getFieldRequiredErrors(values, ['phoneOrEmail'], translate);
```

The `'reasonForLeaving'` field is missing from the required fields array, so the
form considers it valid even when empty.

## Solution

Add `'reasonForLeaving'` to the required fields array in the `validate` function.

### Files Changed

1. **`src/pages/settings/Security/CloseAccountPage.tsx`** - Add `reasonForLeaving` to required fields validation
2. **`tests/unit/CloseAccountPageTest.ts`** - Add test coverage for the reason field validation

## How to Submit

1. Fork `Expensify/App`
2. Create a branch from `main`
3. Apply the patches from this solution
4. Run tests: `npx jest tests/unit/CloseAccountPageTest.ts`
5. Submit a PR referencing issue #85632
6. Follow Expensify's contributing guidelines: https://github.com/Expensify/ReactNativeChat/blob/main/contributingGuides/CONTRIBUTING.md

### Important Expensify Process Notes

- You must first submit a "Proposal" comment on the issue (already done by others)
- The Contributor+ reviewer must approve the proposal
- Only then should you submit a PR
- PRs without approved proposals are rejected
- Payment is processed through Upwork after merge

---

## Backup Bounty: asyncapi/cli #2027

Also included is a solution for asyncapi/cli issue #2027 (CLI hangs with unreachable
registry URL), part of the AsyncAPI Bounty Program 2026-04 (issue #2039).

- **URL**: https://github.com/asyncapi/cli/issues/2027
- **Repository**: asyncapi/cli (269 stars, TypeScript)
