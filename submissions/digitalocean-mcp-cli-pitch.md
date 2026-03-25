# DigitalOcean Write for DOnations Submission — MCP CLI Article

**Submission URL:** https://www.digitalocean.com/community/pages/write-for-digitalocean
**Expected Pay:** $400 per new tutorial (+ $25 charity donation)
**Article:** Building a CLI That Controls Any Website Using Chrome DevTools Protocol and AI
**Word Count:** ~2,400 words

**Note:** The Write for DOnations program may still be in a paused/limited state. Check the submission page for current availability before submitting. If the program is open, submit the writing sample first; DigitalOcean pairs you with an editor before accepting a topic.

---

## Step 1: Writing Sample Submission

DigitalOcean requires a short writing sample first, before accepting a topic proposal. Submit this via their application form at the URL above.

**Writing Sample (excerpt from the article — first 500 words):**

> Browser automation has traditionally meant spinning up headless instances, wrestling with authentication flows, and maintaining fragile selectors. But there is a better way. By connecting a CLI tool directly to your *existing* browser session through the Chrome DevTools Protocol (CDP), you can build command-line interfaces that control any website you are already logged into — no credential management, no CAPTCHA solving, no cookie juggling.
>
> In this tutorial, you will build a TypeScript CLI that attaches to a running Chrome instance, executes scripts on live pages, extracts structured data, and bridges the gap between terminal workflows and the modern web.
>
> ## Prerequisites
>
> Before you begin this tutorial, you will need:
>
> - Node.js 18+ installed on your local machine. Follow the tutorial for your OS: [How To Install Node.js on Ubuntu 22.04](link) or visit nodejs.org.
> - Google Chrome installed with access to launch it from the command line.
> - Familiarity with TypeScript and basic command-line usage.
> - A terminal and text editor (VS Code recommended).

---

## Step 2: Topic Proposal (once accepted as a writer)

**Proposed Title:** How To Build a Browser-Controlling CLI with Chrome DevTools Protocol and TypeScript

**DigitalOcean-style title format:** "How To [Action] with [Technology]"

### Proposal Outline

**Introduction:**
- What the reader will build: A TypeScript CLI that connects to a running Chrome instance via CDP
- Why this approach: skip authentication complexity by reusing live browser sessions
- What MCP is and why it matters for AI tooling

**Prerequisites:**
- Node.js 18+
- Google Chrome
- Basic TypeScript knowledge
- Familiarity with npm

**Step 1 — Launching Chrome with Remote Debugging**
- Platform-specific commands (macOS, Linux, Ubuntu)
- Verifying the debugging endpoint with curl

**Step 2 — Setting Up the TypeScript Project**
- Initializing the project
- Installing dependencies: chrome-remote-interface, commander, tsx

**Step 3 — Building the CDP Connection Module**
- listTabs(): Query CDP for open page targets
- connectToTab(): Open WebSocket connection
- evaluateOnPage(): Execute JavaScript in page context

**Step 4 — Building the CLI Interface**
- tabs command: list all open tabs
- eval command: run JavaScript in a specific tab
- extract command: extract structured data with CSS selectors

**Step 5 — Adding Network Interception**
- Capturing API responses from SPAs
- Getting structured JSON data without DOM scraping

**Step 6 — Advanced Patterns**
- Cookie extraction for downstream CLI tools
- Header injection
- Waiting for dynamic content

**Step 7 — Wrapping as an MCP Server for AI Agents**
- Minimal MCP server with @modelcontextprotocol/sdk
- Exposing list_tabs, evaluate, and extract_content as AI-callable tools

**Conclusion:**
- Recap of what was built
- Suggested next steps: site-specific commands, TUI interface, production hardening

### Why this fits DigitalOcean

- **Step-by-step tutorial format** matches DO's editorial style exactly
- **TypeScript + Node.js** is a core DO audience technology
- **Original content** — there are no existing DO tutorials on CDP CLI tools or MCP servers
- **Practical and reproducible** — every step can be followed on a fresh Ubuntu droplet

---

## Notes on DigitalOcean Style Adaptation

The existing article would need these modifications for DO:
1. Reformat title to "How To..." style
2. Add Prerequisites section with links to DO tutorials
3. Add explicit step numbering (Step 1, Step 2, etc.) — already mostly done
4. Add testing/verification commands after each step
5. Remove promotional language; keep objective, instructional tone
6. Add a Conclusion section with "what you built" recap
7. Target Ubuntu/Debian for platform-specific commands

The core technical content is ready. Adaptation to DO style would take 1-2 hours.
