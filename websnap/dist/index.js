#!/usr/bin/env node
"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const commander_1 = require("commander");
const fetcher_1 = require("./fetcher");
const parser_1 = require("./parser");
const formatter_1 = require("./formatter");
const summarizer_1 = require("./summarizer");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const VERSION = "1.0.0";
const program = new commander_1.Command();
program
    .name("websnap")
    .description("Turn any URL into clean markdown. A better reader mode for your terminal.")
    .version(VERSION);
// Default command: snap a single URL
program
    .argument("[url]", "URL to snap")
    .option("--json", "Output structured JSON instead of markdown")
    .option("--summary", "Generate an AI-powered 3-sentence summary")
    .option("--raw", "Output raw extracted HTML before markdown conversion")
    .option("-o, --output <file>", "Write output to a file instead of stdout")
    .option("--cdp <endpoint>", "Chrome DevTools Protocol endpoint", "http://127.0.0.1:9222")
    .option("--timeout <ms>", "Page load timeout in milliseconds", "15000")
    .option("--no-headless", "Use visible browser (requires CDP connection)")
    .option("--user-agent <string>", "Custom User-Agent header")
    .action(async (url, options) => {
    if (!url) {
        program.help();
        return;
    }
    await snapURL(url, options);
});
// Batch command
program
    .command("batch <file>")
    .description("Batch process URLs from a file (one URL per line)")
    .option("--json", "Output structured JSON for each URL")
    .option("--summary", "Generate AI summaries for each URL")
    .option("--outdir <dir>", "Write each result to a separate file in this directory")
    .option("--cdp <endpoint>", "Chrome DevTools Protocol endpoint", "http://127.0.0.1:9222")
    .option("--timeout <ms>", "Page load timeout in milliseconds", "15000")
    .option("--delay <ms>", "Delay between requests in milliseconds", "1000")
    .action(async (file, options) => {
    await batchProcess(file, options);
});
async function snapURL(url, options) {
    const timeout = parseInt(options.timeout, 10) || 15000;
    try {
        // Validate URL
        const parsedUrl = new URL(url);
        if (!["http:", "https:"].includes(parsedUrl.protocol)) {
            console.error(`\x1b[31mError:\x1b[0m Invalid protocol "${parsedUrl.protocol}". Use http: or https:`);
            process.exit(1);
        }
    }
    catch {
        console.error(`\x1b[31mError:\x1b[0m Invalid URL "${url}"`);
        process.exit(1);
    }
    let html;
    try {
        process.stderr.write(`\x1b[90mFetching ${url}...\x1b[0m\n`);
        html = await (0, fetcher_1.fetchPage)(url, {
            cdpEndpoint: options.cdp,
            timeout,
            userAgent: options.userAgent,
        });
    }
    catch (err) {
        console.error(`\x1b[31mError fetching page:\x1b[0m ${err.message || err}`);
        process.exit(1);
    }
    if (options.raw) {
        output(html, options.output);
        return null;
    }
    const article = (0, parser_1.parseContent)(html, url);
    if (options.summary) {
        process.stderr.write(`\x1b[90mGenerating summary...\x1b[0m\n`);
        const summaryText = await (0, summarizer_1.summarize)(article);
        if (options.json) {
            const jsonOut = {
                url,
                title: article.title,
                author: article.author,
                date: article.date,
                summary: summaryText,
                wordCount: article.wordCount,
                readingTime: article.readingTime,
            };
            output(JSON.stringify(jsonOut, null, 2), options.output);
        }
        else {
            const lines = [
                `# ${article.title}`,
                "",
                article.author ? `*By ${article.author}*` : "",
                article.date ? `*${article.date}*` : "",
                "",
                "## Summary",
                "",
                summaryText,
                "",
                `---`,
                `*Source: ${url}*`,
            ]
                .filter(Boolean)
                .join("\n");
            output(lines, options.output);
        }
        return article;
    }
    if (options.json) {
        output((0, formatter_1.formatJSON)(article, url), options.output);
    }
    else {
        output((0, formatter_1.formatMarkdown)(article, url), options.output);
    }
    return article;
}
async function batchProcess(file, options) {
    const filePath = path.resolve(file);
    if (!fs.existsSync(filePath)) {
        console.error(`\x1b[31mError:\x1b[0m File not found: ${filePath}`);
        process.exit(1);
    }
    const content = fs.readFileSync(filePath, "utf-8");
    const urls = content
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith("#"));
    if (urls.length === 0) {
        console.error(`\x1b[31mError:\x1b[0m No URLs found in ${filePath}`);
        process.exit(1);
    }
    process.stderr.write(`\x1b[90mProcessing ${urls.length} URL(s)...\x1b[0m\n`);
    if (options.outdir) {
        fs.mkdirSync(options.outdir, { recursive: true });
    }
    const delay = parseInt(options.delay, 10) || 1000;
    const results = [];
    let successCount = 0;
    let failCount = 0;
    for (let i = 0; i < urls.length; i++) {
        const url = urls[i];
        process.stderr.write(`\x1b[90m[${i + 1}/${urls.length}] ${url}\x1b[0m\n`);
        try {
            const html = await (0, fetcher_1.fetchPage)(url, {
                cdpEndpoint: options.cdp,
                timeout: parseInt(options.timeout, 10) || 15000,
                userAgent: options.userAgent,
            });
            const article = (0, parser_1.parseContent)(html, url);
            if (options.outdir) {
                const slug = slugify(article.title || `page-${i + 1}`);
                const ext = options.json ? ".json" : ".md";
                const outPath = path.join(options.outdir, slug + ext);
                const content = options.json
                    ? (0, formatter_1.formatJSON)(article, url)
                    : (0, formatter_1.formatMarkdown)(article, url);
                fs.writeFileSync(outPath, content, "utf-8");
                process.stderr.write(`  \x1b[32m->\x1b[0m ${outPath}\n`);
            }
            if (options.json) {
                results.push({
                    url,
                    title: article.title,
                    author: article.author,
                    date: article.date,
                    wordCount: article.wordCount,
                    readingTime: article.readingTime,
                    status: "ok",
                });
            }
            successCount++;
        }
        catch (err) {
            process.stderr.write(`  \x1b[31mFailed:\x1b[0m ${err.message || err}\n`);
            if (options.json) {
                results.push({ url, status: "error", error: err.message || String(err) });
            }
            failCount++;
        }
        // Delay between requests (skip after last)
        if (i < urls.length - 1 && delay > 0) {
            await new Promise((r) => setTimeout(r, delay));
        }
    }
    process.stderr.write(`\n\x1b[90mDone: ${successCount} succeeded, ${failCount} failed\x1b[0m\n`);
    if (options.json && !options.outdir) {
        console.log(JSON.stringify(results, null, 2));
    }
}
function output(content, filePath) {
    if (filePath) {
        const resolved = path.resolve(filePath);
        fs.mkdirSync(path.dirname(resolved), { recursive: true });
        fs.writeFileSync(resolved, content, "utf-8");
        process.stderr.write(`\x1b[32mWritten to ${resolved}\x1b[0m\n`);
    }
    else {
        console.log(content);
    }
}
function slugify(text) {
    return text
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .substring(0, 80);
}
program.parse(process.argv);
//# sourceMappingURL=index.js.map