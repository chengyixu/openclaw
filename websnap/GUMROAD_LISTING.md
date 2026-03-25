# Gumroad Product Listing

## Product Title

**websnap -- Turn Any URL into Clean Markdown**

## Pricing

**$15** (one-time purchase)

## Short Description

A powerful CLI tool that converts any webpage into clean, readable markdown. Like "reader mode" for your terminal -- but better. Supports AI-powered summaries, batch processing, and Chrome CDP integration for JavaScript-heavy or login-required pages.

## Full Description

### What is websnap?

websnap is a command-line tool that fetches any URL and converts it into beautifully formatted markdown. It strips out ads, navigation, popups, and clutter -- leaving you with just the article content, perfectly structured.

Whether you're building a knowledge base, archiving research, feeding content to LLMs, or just want to read articles without distractions, websnap has you covered.

### Key Features

- **URL to Markdown** -- Instantly convert any webpage into clean, readable markdown
- **AI-Powered Summaries** -- Get 3-sentence summaries via OpenAI, Anthropic, Ollama, or a built-in extractive fallback
- **Structured JSON Output** -- Export articles as structured JSON with title, author, date, word count, and reading time
- **Batch Processing** -- Process hundreds of URLs from a file in one command
- **Chrome CDP Integration** -- Fetch JavaScript-rendered pages and login-required content by connecting to your running Chrome browser
- **Smart Content Extraction** -- Readability-inspired algorithm that identifies the main content and strips away noise
- **Metadata Extraction** -- Automatically extracts title, author, publish date, site name, and description from meta tags
- **Zero Config for Static Pages** -- Works out of the box with plain HTTP fetch; Chrome CDP is optional
- **Pipe-Friendly** -- Output to stdout, pipe to other tools (glow, pbcopy, jq), or save to files
- **Lightweight** -- Only 2 runtime dependencies (commander, node-html-markdown). No Puppeteer, no Playwright.
- **Cross-Platform** -- Works on macOS, Linux, and Windows with Node.js 18+

### Who Is This For?

- **Developers** who want to extract article content for processing, archiving, or feeding to LLMs
- **Researchers** who need to batch-download and organize web articles
- **Writers** who want distraction-free reading in the terminal
- **AI/ML Engineers** building datasets from web content
- **Anyone** who prefers the terminal over bloated browser extensions

### What You Get

- Full source code (TypeScript)
- npm package: `npm install -g @wilsonxu/websnap`
- Lifetime updates
- MIT license -- use in personal and commercial projects

### Quick Start

```bash
npm install -g @wilsonxu/websnap

# Convert a URL to markdown
websnap https://example.com

# Get a JSON summary
websnap https://example.com --json --summary

# Batch process
websnap batch urls.txt --outdir ./articles
```

### Requirements

- Node.js 18 or later
- (Optional) Chrome with remote debugging for JS-heavy sites
- (Optional) OpenAI/Anthropic API key or local Ollama for AI summaries

## Screenshots

<!-- Replace these placeholders with actual screenshots -->

![Screenshot 1: Basic usage -- URL to markdown output](screenshots/basic-usage.png)

![Screenshot 2: JSON output with metadata](screenshots/json-output.png)

![Screenshot 3: AI-powered summary](screenshots/summary-output.png)

![Screenshot 4: Batch processing multiple URLs](screenshots/batch-processing.png)

## Tags

cli, markdown, reader-mode, web-scraper, article-extractor, terminal, developer-tools, productivity

## Category

Software Development > Developer Tools
