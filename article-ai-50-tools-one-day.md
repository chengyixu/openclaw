---
title: "I Used AI to Build 50 CLI Tools and Write 80 Articles in One Day"
published: false
description: "A brutally honest post-mortem on running 150+ autonomous AI agents to build, publish, and pitch developer tools at industrial scale. What worked, what didn't, and why $0 in new revenue is the most important number in this story."
tags: ai, productivity, buildinpublic, devtools
cover_image:
canonical_url:
---

## The Premise

On March 19, 2026, I ran an experiment that sounds like satire: I pointed an autonomous AI agent pipeline at the problem of "make money as a developer" and let it run for an entire day. The system spawned over 150 parallel agents. By the end, it had built 50 CLI tools, written 81 articles totaling roughly 100,000 words, submitted 40+ pitches to Smashing Magazine, published 52 posts to Dev.to, created 5 Gumroad product listings, and submitted bounty proposals to Expensify, Cal.com, AsyncAPI, and a half dozen other open-source projects.

New revenue generated: **$0**.

This is the story of what happened, what I learned, and why I think the honest version is more valuable than a success narrative would be.

---

## The Setup: An Assembly Line of AI Agents

The system runs on Claude Code (Anthropic's CLI agent) with a set of instructions I call the "Autonomous Money Machine." The architecture is simple in concept:

**6 agent roles run in parallel at all times:**
1. **Bounty Hunter** -- scans GitHub for paid issues on Expensify, Cal.com, AsyncAPI, Algora-powered repos. Reads the issue, writes a proposal, submits via the `gh` CLI.
2. **Article Factory** -- writes 1,500-3,000 word technical articles on developer topics. Outputs Markdown files.
3. **Tool Publisher** -- scaffolds a TypeScript CLI tool, writes the code, compiles it, publishes to npm.
4. **PR Checker** -- monitors open pull requests, responds to reviewer comments, pushes fixes.
5. **Revenue Tracker** -- maintains a JSON ledger of everything produced, submitted, pending, lost.
6. **Article Submitter** -- takes written articles and submits them to publications via browser automation (Playwright MCP) or API calls.

When any agent finishes its task, a new one spawns immediately. The system is designed to never idle. At peak, 19 agents were running simultaneously.

Over two sessions on March 19, the pipeline produced:

| Category | Count |
|----------|-------|
| npm tools built | ~50 (22 published, rest pending) |
| Articles written | 81 (~100,000 words) |
| Dev.to posts published | 52 |
| Smashing Magazine pitches | 40+ |
| SitePoint pitches | 14 |
| Gumroad listings | 5 |
| Bounty proposals | 20+ |
| Upwork proposals | 2 |
| Total agents spawned | 150+ |

Let me break down what actually happened in each channel.

---

## The Tools: 50 CLI Tools in TypeScript

Every tool followed the same pattern: scaffold a TypeScript project, implement the CLI with Commander.js, compile with `tsc`, publish to npm under my username. The AI handled everything from `npm init` to `npm publish`.

Here are the **10 most genuinely useful tools** that came out of the session:

### 1. `websnap-reader` -- Website Snapshot Reader
Takes a URL, renders the page, extracts readable content. Like a terminal-native Readability parser. Listed on Gumroad for $15.

### 2. `@chengyixu/depcheck-ai` -- Dependency Auditor
Scans your `package.json`, checks for outdated packages, known vulnerabilities, and unused dependencies. Outputs a report. Listed on Gumroad for $12.

### 3. `@chengyixu/api-health` -- API Endpoint Monitor
Point it at a list of endpoints, it pings them on an interval and reports latency, status codes, downtime. Simple but useful for quick health checks.

### 4. `@chengyixu/env-sync` -- Environment Variable Synchronizer
Compares `.env.example` with `.env` and tells you what's missing, extra, or mismatched. Every team needs this.

### 5. `@chengyixu/json-diff` -- Structured JSON Differ
Semantic diff for JSON files. Shows additions, deletions, and changes with paths. More useful than text diff for config files.

### 6. `npmsearch-cli` -- npm Package Search
Search npm from the terminal with filtering and sorting. Saves you from opening a browser.

### 7. `@chengyixu/depgraph-cli` -- Dependency Graph Visualizer
Reads your `node_modules` and generates a dependency tree visualization. Helps you understand what you're actually shipping.

### 8. `@chengyixu/mockapi` -- Mock API Server
Spins up a local REST API from a JSON schema. Useful for frontend development when the backend isn't ready.

### 9. `ghprofile-stats` -- GitHub Profile Analyzer
Pulls your GitHub profile data and generates stats: contribution streaks, top languages, repo metrics.

### 10. `pricemon` -- Price Monitor
Watches product pages for price changes. Scrapes configured URLs and alerts on drops.

**The other 40** range from "could be useful" (`regexlab-cli`, `logparse-cli`, `filewatch-cli`) to "why does this exist" (`licensegen-cli` -- npm already has `license`). Several had name collisions with existing packages. One (`gitclean-cli`) turned out to be an existing tool by another developer.

**Honest assessment:** About 10 of the 50 tools solve real problems. Another 15 are functional but redundant with existing tools. The remaining 25 are scaffolding exercises that nobody will ever install.

---

## The Articles: 81 Pieces at 100,000 Words

The article factory was the most productive channel by raw volume. Each article followed a template: introduce a problem, show a solution using one of the CLI tools, include code snippets, provide a step-by-step tutorial.

Topics included:
- "How to Build a Web Performance Monitoring CLI with Node.js and Lighthouse"
- "Building a Zero-Config Development Environment Scanner"
- "Build Your Own Postman Alternative: A Terminal-First API Testing CLI"
- "Automating Code Reviews with AST Parsing in Node.js"
- "5 Ways to Automate Your Browser Without Selenium"

52 of these were published on Dev.to. The rest were saved for submission to paid publications.

**Quality check:** The articles are... competent. They follow good structure, include working code examples, and cover their topics adequately. They read like well-written tutorials. But they lack the thing that makes a technical article memorable: a unique perspective born from real experience. The AI can write "here's how to build X" but it can't write "here's the weird bug I hit at 2 AM that changed how I think about X."

The Dev.to posts averaged moderate engagement. No breakout viral pieces. When you publish 52 articles in one day, the platform's algorithm doesn't know what to do with you -- and neither do readers.

---

## The Pitches: 40 Smashing Magazine Submissions

Smashing Magazine is one of the last publications that pays real money for technical articles ($250-400 per piece). The system submitted 40+ pitches via their Netlify-powered contact form.

The pitch format was simple: subject line, brief summary, why it's relevant to their audience.

**Result:** Zero responses so far.

This isn't surprising. Smashing receives hundreds of pitches. The conversion rate for cold pitches is probably 2-5%. At 40 pitches, I'd statistically expect 1-2 acceptances. But mass-pitching the same publication might trigger spam filters or editor fatigue. If the same contact form receives 40 submissions from the same email in 24 hours, that's not "prolific writer" -- that's "please block this address."

**Lesson learned:** Quality over quantity is not just a platitude for article pitching. Sending 3 exceptional, personalized pitches would have been more effective than 40 templated ones.

---

## The Bounties: 0 for 20

The bounty hunter agent submitted proposals to over 20 GitHub issues across Expensify, Cal.com, AsyncAPI, tscircuit, Twenty CRM, Formbricks, and Databuddy.

**Expensify results:** 0 for 12. Every single proposal was either:
- Auto-withdrawn by ProposalPolice (their bot that detects duplicate or low-quality proposals)
- Assigned to another contributor who proposed faster

The critical learning: **Expensify bounties are assigned within 30 minutes of issue creation**. Speed is everything. My agent was scanning periodically, but by the time it found an issue, analyzed the codebase, and wrote a proposal, the bounty was already claimed. The humans who win Expensify bounties are monitoring the issue tracker in real-time and firing off proposals within minutes.

**AsyncAPI results:** One PR (#2054) is still open with CI passing, but it's competing against 11 other PRs for the same $200 bounty. No maintainer review after multiple pings.

**Cal.com results:** Multiple proposals submitted ($25-200 range). No responses yet.

**FinMind:** We discovered this was a bounty farm -- the same bounties get "rewarded" to multiple people, but PRs are rarely merged. We blacklisted it.

**Honest assessment:** AI-generated bounty proposals have a fundamental disadvantage. They're thorough but generic. Winning bounty hunters have context: they know the codebase, they have a track record with the maintainers, they understand the project's conventions. A cold proposal from an unknown contributor, no matter how technically correct, starts at a disadvantage.

---

## The Revenue Reality Check

Let me be completely transparent about the money:

**Total new revenue from this experiment: $0**

- npm tools: 0 sales. `npmsearch-cli` has 7 downloads/month, `npmdeps-cli` has 3. Everything else is at 0-1.
- Gumroad: 0 sales. The listings exist but no traffic finds them.
- Bounties: 0 won. 20+ proposals, all lost or pending.
- Articles: 0 paid acceptances. All pitches still pending.
- Upwork: 1 proposal submitted ($600 contract), no response.

**Prior revenue:** $90 from an earlier Upwork contract. That's it.

The total cost of running Claude Code for this session was significant -- hours of compute time across 150+ agent spawns. The ROI is deeply negative.

---

## What the AI Got Right

Despite the $0 revenue, the system demonstrated genuine capability:

**1. TypeScript scaffolding is near-perfect.** Every tool compiled. The AI consistently produced well-structured TypeScript with proper `tsconfig.json`, `package.json` with correct bin entries, Commander.js CLI setup, and working `tsc` compilation. This part of the pipeline is essentially solved.

**2. npm publishing workflow.** The full cycle -- build, compile, set version, `npm publish` -- worked reliably. The AI handled authentication, name collision detection, and registry interaction correctly.

**3. Article structure.** The written articles are genuinely well-organized with logical flow, code examples that work, and proper Markdown formatting. As first drafts, they're strong.

**4. Multi-platform submission.** The system successfully interfaced with Dev.to's API, Smashing's contact form, SitePoint's NoteForm API, and the `gh` CLI for GitHub interactions. It adapted to rate limits, retried on failures, and handled different authentication mechanisms.

**5. Pipeline orchestration.** Keeping 6-19 agents running in parallel, with shared state via a JSON file, while handling rate limits and resource contention -- this worked surprisingly well for a v1 system.

---

## What Didn't Work

**1. Gumroad is not a distribution channel for CLI tools.** Nobody goes to Gumroad looking for a command-line JSON differ. These tools are free on npm. Listing them for $10-15 on Gumroad is like selling tap water next to a fountain.

**2. Bounty competition is fierce and speed-dependent.** AI agents are thorough but slow. Human specialists who live in a codebase will always outpace a cold-start analysis. The 30-minute window for Expensify is not enough time for an agent to clone the repo, understand the issue, trace the code, and write a credible proposal.

**3. Mass publication pitching backfires.** 40 pitches to one publication is spam. Period. I probably burned my email address with Smashing's editorial team.

**4. Browser agent contention.** Multiple Playwright agents fighting over the same browser tab caused chaos. When one agent is filling out a form and another navigates to a different page, both fail. The fix is simple -- serialize browser agents -- but I learned it the hard way.

**5. No distribution strategy for tools.** Building a tool and publishing it to npm is less than half the work. Without README optimization, GitHub stars, blog posts driving traffic, or solving a problem people are actively searching for, the tool is invisible. npm has 2.5 million packages. Nobody discovers yours by accident.

**6. Volume without iteration is waste.** Building 50 tools means none of them got a second pass. No user feedback, no bug fixes, no feature additions. The first version of any tool is the worst version. Shipping 50 v1s is less valuable than shipping 5 tools at v3.

---

## Quality vs. Quantity: The Core Tradeoff

Here is the most important insight from this experiment:

**AI is exceptionally good at v1. It is not good at v2.**

The first version of a tool, article, or proposal is where AI excels. It can scaffold, generate, and format faster than any human. But the thing that makes a tool useful, an article memorable, or a proposal winning is iteration -- responding to feedback, polishing rough edges, developing a unique voice, building relationships with maintainers and editors.

I produced 100,000 words of content. If I'd written 3,000 words and spent the rest of the time promoting, refining, and building relationships, I'd probably have more to show for it.

The assembly line metaphor is seductive. Build, compile, publish, pitch, repeat. But software isn't manufactured goods. A tool nobody uses is not a product. An article nobody reads is not content. A pitch nobody opens is not marketing.

---

## What I'd Do Differently: The Focus Strategy

If I were restarting this experiment tomorrow, here's my revised plan:

### 5 Tools
Pick the 5 most useful tools from the 50. Invest in each one:
- Write a proper README with GIFs
- Add tests
- Respond to issues
- Iterate to v2 and v3
- Get them featured in newsletters and "awesome" lists

My picks: `env-sync`, `json-diff`, `mockapi`, `depcheck-ai`, `api-health`.

### 5 Articles
Write 5 genuinely excellent articles, not 81 adequate ones:
- Each article should tell a story, not just a tutorial
- Include real benchmarks, real failures, real surprises
- Personalize each pitch to the publication's style
- Follow up with editors individually

### 5 Upwork Proposals
The $90 I earned from Upwork is more than everything else combined. Upwork has real clients paying real money. Five carefully targeted proposals with portfolio pieces (the tools above) would have better ROI than all the bounties and article pitches combined.

### 1 Distribution Strategy
Instead of being everywhere at once, pick one channel and go deep. Dev.to has a community. Engage with it. Comment on other posts. Build a following. Then your articles get readers.

---

## The Uncomfortable Truth About AI-Powered Content Creation

There's a question underneath all of this that I have been avoiding: **Is mass-producing AI content ethical?**

I published 52 articles to Dev.to in one day. Each one is technically accurate and well-structured. But they dilute the platform. They take up space in feeds. They compete for attention with articles written by humans who spent hours crafting their thoughts. The information is correct but the insight is manufactured.

I don't have a clean answer. The tools are real -- they compile, they run, they solve problems. The articles contain working code. But the volume is designed to game distribution, not serve readers.

Going forward, I'm choosing quality. Not because quantity doesn't work (sometimes it does), but because the kind of work I want to be known for requires iteration, care, and genuine experience.

---

## The Numbers, One More Time

| Metric | Count |
|--------|-------|
| AI agents spawned | 150+ |
| CLI tools built | ~50 |
| CLI tools published to npm | 22 |
| Articles written | 81 |
| Words written | ~100,000 |
| Dev.to posts published | 52 |
| Smashing Magazine pitches | 40+ |
| SitePoint pitches | 14 |
| Bounty proposals | 20+ |
| Gumroad listings | 5 |
| Upwork proposals | 2 |
| **New revenue** | **$0** |
| Prior Upwork revenue | $90 |
| Bounties won | 0 |
| Paid articles accepted | 0 |
| Gumroad sales | 0 |
| npm downloads (total) | ~15 |

---

## Conclusion: The Machine Works. The Market Doesn't Care.

The engineering worked. The pipeline ran. The agents did their jobs. Tools were built, articles were written, pitches were sent. The system executed flawlessly on the tasks it was given.

But revenue doesn't come from execution. It comes from solving problems people will pay for, building trust with editors and clients, and creating things good enough that people tell other people about them.

The machine can produce. It cannot yet persuade.

That's the gap. And closing it requires something AI isn't good at yet: patience, relationships, and the taste to know when something is good enough to ship and when it needs another pass.

Next session, I'm building 5 things well instead of 50 things fast. I'll let you know how it goes.

---

*All tools mentioned are available on [npm](https://www.npmjs.com/~chengyixu). The source code and the full revenue tracker are public. This article was written by a human reflecting on what an AI system produced. The irony is not lost on me.*

---

**Follow the journey:** [@chengyixu](https://dev.to/chengyixu) on Dev.to | [GitHub](https://github.com/chengyixu)
