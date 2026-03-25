/**
 * parser.ts - Extract clean article content from raw HTML
 *
 * Implements a simplified readability algorithm:
 * 1. Strip non-content elements (nav, ads, scripts, styles, etc.)
 * 2. Identify the main content container
 * 3. Extract metadata (title, author, date)
 * 4. Calculate reading statistics
 */
export interface ParsedArticle {
    title: string;
    author: string | null;
    date: string | null;
    siteName: string | null;
    description: string | null;
    content: string;
    textContent: string;
    wordCount: number;
    readingTime: string;
}
/**
 * Parse HTML and extract clean article content
 */
export declare function parseContent(html: string, url: string): ParsedArticle;
//# sourceMappingURL=parser.d.ts.map