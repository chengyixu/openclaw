/**
 * formatter.ts - Convert parsed articles to markdown or JSON output
 */
import { ParsedArticle } from "./parser";
/**
 * Format article as clean markdown
 */
export declare function formatMarkdown(article: ParsedArticle, url: string): string;
/**
 * Format article as structured JSON
 */
export declare function formatJSON(article: ParsedArticle, url: string): string;
/**
 * Format a prompt for AI summarization
 */
export declare function formatSummaryPrompt(article: ParsedArticle): string;
//# sourceMappingURL=formatter.d.ts.map