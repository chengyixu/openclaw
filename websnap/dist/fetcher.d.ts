/**
 * fetcher.ts - Page fetching via Chrome CDP or plain HTTP
 *
 * Strategy:
 * 1. Try Chrome CDP connection (port 9222 by default) for JS-rendered pages
 * 2. Fall back to plain HTTP fetch for static pages
 *
 * CDP mode reuses existing Chrome cookies, so login-required pages work
 * if the user has already logged in via their Chrome browser.
 */
export interface FetchOptions {
    cdpEndpoint?: string;
    timeout?: number;
    userAgent?: string;
}
/**
 * Fetch a page's HTML content. Tries CDP first, then falls back to HTTP.
 */
export declare function fetchPage(url: string, options?: FetchOptions): Promise<string>;
//# sourceMappingURL=fetcher.d.ts.map