# Bounty Submission Guide

## Priority 1: Expensify/App #85632 ($250 USD)

### Status Assessment
- Issue created: 2026-03-18
- 2 proposals already submitted with the same fix
- Proposals are awaiting Contributor+ review by @Krishna2323
- **Risk**: High competition. Proposals are first-come-first-served at Expensify.

### Process (Expensify-specific)
1. You CANNOT just submit a PR. You must follow their process:
   - A Contributor+ reviewer approves one of the existing proposals
   - That contributor is then "hired" via Upwork
   - Only the hired contributor should submit a PR
2. If you want to compete, submit your own proposal on the issue immediately
3. Your proposal should reference the same fix but may add additional value

### The Fix (one line change)
File: `src/pages/settings/Security/CloseAccountPage.tsx` line 64

Before:
```typescript
const errors = getFieldRequiredErrors(values, ['phoneOrEmail'], translate);
```

After:
```typescript
const errors = getFieldRequiredErrors(values, ['reasonForLeaving', 'phoneOrEmail'], translate);
```

### To Submit a PR (after being hired)
```bash
git clone https://github.com/Expensify/App.git
cd App
git checkout -b fix/85632-require-reason-for-closing-account
# Apply the one-line change
# Run tests: npx jest tests/unit/CloseAccountPageTest.ts
git add src/pages/settings/Security/CloseAccountPage.tsx
git commit -m "fix: require reason field when closing account

The validate function in CloseAccountPage.tsx only checked 'phoneOrEmail'
as a required field but not 'reasonForLeaving', allowing users to close
their account without providing any feedback.

Fixes #85632"
```

---

## Priority 2: asyncapi/cli #2027 (AsyncAPI Bounty Program)

### Status Assessment
- Part of bounty program issue #2039 (2026-04 quarter)
- PR #2048 already submitted by first-time contributor (basic fix, no tests)
- Your solution is more comprehensive with tests
- AsyncAPI bounty amounts are typically $100-400 per issue

### Process
1. Fork asyncapi/cli
2. Create branch from master
3. Apply the fix from `asyncapi-2027/registry.ts`
4. Add tests from `asyncapi-2027/registry.test.ts`
5. Submit PR referencing issue #2027

### To Submit
```bash
git clone https://github.com/asyncapi/cli.git
cd cli
git checkout -b fix/2027-registry-timeout
# Copy registry.ts to src/utils/generate/registry.ts
# Copy registry.test.ts to test/unit/utils/registry.test.ts
npm install
npm test
git add src/utils/generate/registry.ts test/unit/utils/registry.test.ts
git commit -m "fix: add timeout and HEAD request for registry validation (#2027)

- Add AbortController with 5-second timeout to prevent indefinite hang
- Switch from GET to HEAD for lightweight registry validation
- Provide specific error messages for timeout vs network failure
- Add comprehensive unit tests for registry validation

Fixes #2027"
```

---

## Alternative Bounties to Monitor

If both above are taken, these Expensify issues are fresh and worth watching:

1. **#85669** ($250) - Uploaded receipt not displayed on manual expense (DeployBlocker, Hourly priority)
2. **#85596** ($250) - Slow Form-SubmitButton interaction
3. **#85595** ($250) - Slow Receipt-Image interaction
4. **#85488** ($250) - Add BA personal info RHP loading issue
5. **#85462** ($250) - Android Book Travel phone number tab click issue

Expensify posts new $250 bounties daily. Monitor:
https://github.com/Expensify/App/issues?q=is%3Aopen+is%3Aissue+label%3A%22Help+Wanted%22+sort%3Acreated-desc
