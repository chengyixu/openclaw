"use strict";
/**
 * formatter.ts - Convert parsed articles to markdown or JSON output
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatMarkdown = formatMarkdown;
exports.formatJSON = formatJSON;
exports.formatSummaryPrompt = formatSummaryPrompt;
const node_html_markdown_1 = require("node-html-markdown");
// Singleton converter with sensible defaults
const nhm = new node_html_markdown_1.NodeHtmlMarkdown({
    preferNativeParser: false,
    codeBlockStyle: "fenced",
    bulletMarker: "-",
    strongDelimiter: "**",
    emDelimiter: "*",
    maxConsecutiveNewlines: 2,
}, 
// Custom translators for better output
undefined, undefined);
/**
 * Format article as clean markdown
 */
function formatMarkdown(article, url) {
    const sections = [];
    // Title
    sections.push(`# ${article.title}`);
    // Metadata line
    const metaParts = [];
    if (article.author)
        metaParts.push(`By ${article.author}`);
    if (article.date)
        metaParts.push(article.date);
    if (article.siteName)
        metaParts.push(article.siteName);
    if (metaParts.length > 0) {
        sections.push(`*${metaParts.join(" | ")}*`);
    }
    // Reading stats
    sections.push(`> ${article.wordCount.toLocaleString()} words | ${article.readingTime}`);
    // Description / lead
    if (article.description) {
        sections.push(`**${article.description}**`);
    }
    // Separator
    sections.push("---");
    // Main content converted to markdown
    const markdown = nhm.translate(article.content);
    sections.push(cleanMarkdown(markdown));
    // Footer
    sections.push("---");
    sections.push(`*Source: [${article.title}](${url})*`);
    return sections.join("\n\n");
}
/**
 * Format article as structured JSON
 */
function formatJSON(article, url) {
    const markdown = nhm.translate(article.content);
    const output = {
        url,
        title: article.title,
        author: article.author,
        date: article.date,
        siteName: article.siteName,
        description: article.description,
        content: cleanMarkdown(markdown),
        wordCount: article.wordCount,
        readingTime: article.readingTime,
        extractedAt: new Date().toISOString(),
    };
    return JSON.stringify(output, null, 2);
}
/**
 * Format a prompt for AI summarization
 */
function formatSummaryPrompt(article) {
    // Truncate to ~3000 words to keep within context limits
    const words = article.textContent.split(/\s+/);
    const truncated = words.length > 3000 ? words.slice(0, 3000).join(" ") + "..." : article.textContent;
    return [
        "Summarize the following article in exactly 3 concise sentences.",
        "Focus on the key points, findings, or arguments.",
        "Write in a neutral, informative tone.",
        "",
        `Title: ${article.title}`,
        article.author ? `Author: ${article.author}` : "",
        "",
        "Article text:",
        truncated,
        "",
        "Your 3-sentence summary:",
    ]
        .filter((line) => line !== undefined)
        .join("\n");
}
/**
 * Clean up markdown output
 */
function cleanMarkdown(md) {
    return (md
        // Remove excessive blank lines
        .replace(/\n{4,}/g, "\n\n\n")
        // Remove trailing whitespace on lines
        .replace(/[ \t]+$/gm, "")
        // Clean up link references that have no href
        .replace(/\[([^\]]+)\]\(\s*\)/g, "$1")
        // Remove empty headings
        .replace(/^#{1,6}\s*$/gm, "")
        // Remove image alt text that's just whitespace
        .replace(/!\[\s*\]\([^)]+\)/g, "")
        // Normalize bullet lists
        .replace(/^\*\s/gm, "- ")
        .trim());
}
//# sourceMappingURL=formatter.js.map