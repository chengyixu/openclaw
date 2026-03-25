"use strict";
/**
 * parser.ts - Extract clean article content from raw HTML
 *
 * Implements a simplified readability algorithm:
 * 1. Strip non-content elements (nav, ads, scripts, styles, etc.)
 * 2. Identify the main content container
 * 3. Extract metadata (title, author, date)
 * 4. Calculate reading statistics
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseContent = parseContent;
// Tags to completely remove (including children)
const REMOVE_TAGS = new Set([
    "script",
    "style",
    "noscript",
    "iframe",
    "object",
    "embed",
    "applet",
    "link",
    "meta",
    "svg",
    "canvas",
    "video",
    "audio",
    "source",
    "track",
    "map",
    "area",
]);
// Tags that typically contain navigation, not content
const NAV_TAGS = new Set([
    "nav",
    "header",
    "footer",
    "aside",
    "menu",
    "menuitem",
]);
// Class/ID patterns that indicate non-content
const NOISE_PATTERNS = [
    /\bad[s]?\b/i,
    /\bbanner\b/i,
    /\bbreadcrumb/i,
    /\bcomment/i,
    /\bcommunity/i,
    /\bcover-wrap/i,
    /\bfooter/i,
    /\bheader\b/i,
    /\blegend/i,
    /\bmenu/i,
    /\bmodal/i,
    /\bnav\b/i,
    /\bnavigation/i,
    /\bpopup/i,
    /\brelated/i,
    /\bremark/i,
    /\bsearch/i,
    /\bshare/i,
    /\bsidebar/i,
    /\bsocial/i,
    /\bsponsor/i,
    /\btags?\b/i,
    /\btoolbar/i,
    /\bwidget/i,
    /\bcookie/i,
    /\bgdpr/i,
    /\bnewsletter/i,
    /\bsubscri/i,
    /\bpromo/i,
    /\brecommend/i,
    /\btoast/i,
    /\boverlay/i,
];
// Class/ID patterns that indicate content
const CONTENT_PATTERNS = [
    /\barticle/i,
    /\bbody/i,
    /\bcontent/i,
    /\bentry/i,
    /\bhentry/i,
    /\bmain/i,
    /\bpage/i,
    /\bpost\b/i,
    /\btext/i,
    /\bblog/i,
    /\bstory/i,
];
/**
 * Parse HTML and extract clean article content
 */
function parseContent(html, url) {
    // Extract metadata first (from head)
    const title = extractTitle(html);
    const author = extractMeta(html, [
        'meta[name="author"]',
        'meta[property="article:author"]',
        'meta[name="sailthru.author"]',
        'meta[name="parsely-author"]',
    ]);
    const date = extractMeta(html, [
        'meta[property="article:published_time"]',
        'meta[name="date"]',
        'meta[name="publishdate"]',
        'meta[name="sailthru.date"]',
        'meta[property="og:updated_time"]',
        'meta[name="parsely-pub-date"]',
    ]);
    const siteName = extractMeta(html, [
        'meta[property="og:site_name"]',
        'meta[name="application-name"]',
    ]);
    const description = extractMeta(html, [
        'meta[property="og:description"]',
        'meta[name="description"]',
        'meta[name="twitter:description"]',
    ]);
    // Clean and extract content
    let cleanedHtml = removeTagsCompletely(html, REMOVE_TAGS);
    cleanedHtml = removeNoiseElements(cleanedHtml);
    const contentHtml = extractMainContent(cleanedHtml);
    // Get plain text
    const textContent = htmlToPlainText(contentHtml);
    const words = textContent.split(/\s+/).filter((w) => w.length > 0);
    const wordCount = words.length;
    const readingTime = formatReadingTime(wordCount);
    return {
        title,
        author: author ? cleanText(author) : null,
        date: date ? formatDate(date) : null,
        siteName: siteName ? cleanText(siteName) : null,
        description: description ? cleanText(description) : null,
        content: contentHtml,
        textContent,
        wordCount,
        readingTime,
    };
}
/**
 * Extract the page title from multiple sources
 */
function extractTitle(html) {
    // Try og:title first
    const ogTitle = extractMetaContent(html, 'property="og:title"');
    if (ogTitle)
        return cleanText(ogTitle);
    // Try twitter:title
    const twitterTitle = extractMetaContent(html, 'name="twitter:title"');
    if (twitterTitle)
        return cleanText(twitterTitle);
    // Try <title> tag
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    if (titleMatch) {
        let title = cleanText(titleMatch[1]);
        // Remove site name suffix patterns like " | Site Name" or " - Site Name"
        title = title.replace(/\s*[\|\-\u2013\u2014]\s*[^|\-\u2013\u2014]*$/, "");
        return title;
    }
    // Try first <h1>
    const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    if (h1Match)
        return cleanText(h1Match[1]);
    return "Untitled";
}
/**
 * Extract meta tag content by attribute selector patterns
 */
function extractMeta(html, selectors) {
    for (const selector of selectors) {
        // Parse the selector to get attribute name and value
        const attrMatch = selector.match(/meta\[(\w+)="([^"]+)"\]/);
        if (!attrMatch)
            continue;
        const [, attrName, attrValue] = attrMatch;
        const value = extractMetaContent(html, `${attrName}="${attrValue}"`);
        if (value)
            return value;
    }
    return null;
}
/**
 * Extract content attribute from a meta tag
 */
function extractMetaContent(html, attrString) {
    // Match meta tag with the given attribute, extracting content
    const escapedAttr = attrString.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const patterns = [
        new RegExp(`<meta[^>]*${escapedAttr}[^>]*content="([^"]*)"`, "i"),
        new RegExp(`<meta[^>]*content="([^"]*)"[^>]*${escapedAttr}`, "i"),
        new RegExp(`<meta[^>]*${escapedAttr}[^>]*content='([^']*)'`, "i"),
        new RegExp(`<meta[^>]*content='([^']*)'[^>]*${escapedAttr}`, "i"),
    ];
    for (const pattern of patterns) {
        const match = html.match(pattern);
        if (match && match[1])
            return match[1];
    }
    return null;
}
/**
 * Completely remove specified tags and their content
 */
function removeTagsCompletely(html, tags) {
    let result = html;
    for (const tag of tags) {
        // Self-closing and opening/closing variants
        const selfClosing = new RegExp(`<${tag}[^>]*/\\s*>`, "gi");
        const withContent = new RegExp(`<${tag}[\\s>][\\s\\S]*?<\\/${tag}>`, "gi");
        result = result.replace(withContent, "");
        result = result.replace(selfClosing, "");
    }
    return result;
}
/**
 * Remove elements that match noise patterns based on class/id
 */
function removeNoiseElements(html) {
    let result = html;
    // Remove nav-type tags
    for (const tag of NAV_TAGS) {
        const regex = new RegExp(`<${tag}[\\s>][\\s\\S]*?<\\/${tag}>`, "gi");
        result = result.replace(regex, "");
    }
    // Remove elements with noisy class/id attributes
    // This is a heuristic: find opening tags with class/id matching noise patterns
    // and try to remove the element
    for (const pattern of NOISE_PATTERNS) {
        // Match div/section/aside with matching class or id
        const tagRegex = new RegExp(`<(div|section|aside|ul|ol|form|figure)[^>]*(?:class|id)="[^"]*${pattern.source}[^"]*"[\\s\\S]*?<\\/\\1>`, "gi");
        result = result.replace(tagRegex, "");
    }
    // Remove hidden elements
    result = result.replace(/<[^>]*(?:display\s*:\s*none|visibility\s*:\s*hidden|aria-hidden="true")[^>]*>[\s\S]*?<\/[^>]+>/gi, "");
    return result;
}
/**
 * Extract the main content area from the HTML
 */
function extractMainContent(html) {
    // Try to find <article> tag first
    const articleMatch = html.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
    if (articleMatch && articleMatch[1].length > 200) {
        return articleMatch[1];
    }
    // Try <main> tag
    const mainMatch = html.match(/<main[^>]*>([\s\S]*?)<\/main>/i);
    if (mainMatch && mainMatch[1].length > 200) {
        return mainMatch[1];
    }
    // Try [role="main"]
    const roleMainMatch = html.match(/<[^>]*role="main"[^>]*>([\s\S]*?)<\/[^>]+>/i);
    if (roleMainMatch && roleMainMatch[1].length > 200) {
        return roleMainMatch[1];
    }
    // Try content-indicative class/id
    for (const pattern of CONTENT_PATTERNS) {
        const regex = new RegExp(`<(div|section)[^>]*(?:class|id)="[^"]*${pattern.source}[^"]*"[^>]*>([\\s\\S]*?)<\\/\\1>`, "gi");
        let match;
        let best = "";
        while ((match = regex.exec(html)) !== null) {
            if (match[2].length > best.length) {
                best = match[2];
            }
        }
        if (best.length > 200)
            return best;
    }
    // Fallback: find <body> content
    const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    if (bodyMatch)
        return bodyMatch[1];
    return html;
}
/**
 * Convert HTML to plain text
 */
function htmlToPlainText(html) {
    return html
        // Replace <br> and block elements with newlines
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<\/(p|div|li|h[1-6]|blockquote|tr)>/gi, "\n")
        .replace(/<(p|div|li|h[1-6]|blockquote|tr)[^>]*>/gi, "\n")
        // Remove all remaining HTML tags
        .replace(/<[^>]+>/g, "")
        // Decode common HTML entities
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&nbsp;/g, " ")
        .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(parseInt(code)))
        // Clean up whitespace
        .replace(/[ \t]+/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
}
/**
 * Clean extracted text
 */
function cleanText(text) {
    return text
        .replace(/<[^>]+>/g, "")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&nbsp;/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}
/**
 * Format a date string into a human-readable format
 */
function formatDate(dateStr) {
    try {
        const date = new Date(dateStr);
        if (isNaN(date.getTime()))
            return dateStr;
        return date.toLocaleDateString("en-US", {
            year: "numeric",
            month: "long",
            day: "numeric",
        });
    }
    catch {
        return dateStr;
    }
}
/**
 * Calculate and format reading time
 */
function formatReadingTime(wordCount) {
    const minutes = Math.max(1, Math.ceil(wordCount / 238));
    return `${minutes} min read`;
}
//# sourceMappingURL=parser.js.map