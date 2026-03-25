# Smashing Magazine Pitch Submissions

**Date:** 2026-03-20
**Submitted by:** Wilson Xu (chengyixu@gmail.com)
**Method:** curl POST to https://www.smashingmagazine.com/contact/
**Form fields used:** `form-name=contact-form`, `firstname`, `email`, `contact__subject=Becoming an author`, `contact__msg`
**All responses:** HTTP 200 with "Thank You!" page (Netlify Forms confirmed receipt)

---

## Pitch 1: Mastering Interactive CLI Prompts in Node.js: Beyond readline

**Article source:** `/Users/wilsonxu/.openclaw/article-interactive-cli.md`
**Status:** SUBMITTED (HTTP 200, "thank you!" confirmed)
**Pitch summary:** Covers interactive prompts ecosystem (Inquirer.js, Clack, Prompts), spinners/progress bars, Ink (React in the terminal), accessibility, and testing strategies. ~3,500 words.

---

## Pitch 2: Make Your CLI Tool 10x Faster: Performance Patterns for Node.js

**Article source:** `/Users/wilsonxu/.openclaw/article-cli-performance.md`
**Status:** SUBMITTED (HTTP 200, "thank you!" confirmed)
**Pitch summary:** Lazy imports, parallel I/O, streaming, caching, esbuild compilation, SEA distribution, profiling with 0x/clinic.js. Includes real benchmarks. ~3,000 words.

---

## Pitch 3: Node.js Built-in Test Runner: Should You Ditch Jest and Vitest?

**Article source:** `/Users/wilsonxu/.openclaw/article-node-test-runner.md`
**Status:** SUBMITTED (HTTP 200, "thank you!" confirmed)
**Pitch summary:** Hands-on evaluation of Node 20+ built-in test runner vs Jest/Vitest. Covers mocking, code coverage, watch mode, reporters, limitations, migration guide, and benchmarks. ~3,500 words.

---

## Pitch 4: Node.js Single Executable Applications: Distribute CLI Tools Without Requiring Node

**Article source:** `/Users/wilsonxu/.openclaw/article-node-sea.md`
**Status:** SUBMITTED (HTTP 200, "thank you!" confirmed)
**Pitch summary:** Step-by-step SEA walkthrough, cross-platform builds, code signing, GitHub Actions CI, comparison with pkg/nexe/Deno/Bun. ~3,000 words.

---

## Pitch 5: The 12 Rules of Great CLI UX: Lessons from Building 30 Developer Tools

**Article source:** `/Users/wilsonxu/.openclaw/article-cli-ux-rules.md`
**Status:** SUBMITTED (HTTP 200, "thank you!" confirmed)
**Pitch summary:** 12 concrete rules with production code examples: error messages, stdout/stderr contract, NO_COLOR support, dry-run flags, progress, signal handling, exit codes. ~4,000 words.

---

## Notes

- Smashing Magazine write-for-us guidelines require a "detailed outline of your idea" — all pitches included structured outlines.
- Form discovered by inspecting https://www.smashingmagazine.com/contact/ page source; form-name is `contact-form` (NOT `contact` as previously cached in memory).
- Previous memory note "Smashing contact form works with curl (Netlify Forms): POST smashingmagazine.com/contact/" is correct, but field names are `firstname` and `contact__msg` (not `name`/`message`).
- Response time: typically ~1-2 seconds per submission.
- Expected response from Smashing: 1-3 weeks. If no response, follow up via authors@smashingmagazine.com.
