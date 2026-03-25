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
exports.fetchPrice = fetchPrice;
/**
 * Try fetching the price using plain HTTP fetch + regex extraction first.
 * If that fails (JS-rendered page), fall back to Chrome CDP.
 */
async function fetchPrice(url, selector, forceCDP = false) {
    if (!forceCDP) {
        try {
            const result = await fetchWithHTTP(url, selector);
            if (result.price)
                return result;
        }
        catch {
            // Fall through to CDP
        }
    }
    try {
        const result = await fetchWithCDP(url, selector);
        return result;
    }
    catch (err) {
        return {
            price: null,
            error: `CDP failed: ${err.message || err}`,
            method: 'cdp',
        };
    }
}
async function fetchWithHTTP(url, selector) {
    const response = await fetch(url, {
        headers: {
            'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.9',
        },
        redirect: 'follow',
    });
    if (!response.ok) {
        return { price: null, error: `HTTP ${response.status}`, method: 'fetch' };
    }
    const html = await response.text();
    // Try to extract text content from the selector
    // Convert CSS selector to a simple regex-based extraction
    const price = extractFromHTML(html, selector);
    if (price) {
        return { price, error: null, method: 'fetch' };
    }
    return {
        price: null,
        error: 'Could not extract price from HTML with fetch',
        method: 'fetch',
    };
}
function extractFromHTML(html, selector) {
    // Handle common CSS selectors by converting to regex patterns
    // This is a best-effort approach for static HTML
    // Extract class-based selectors: .class-name
    const classMatch = selector.match(/^\.([a-zA-Z0-9_-]+)$/);
    if (classMatch) {
        const className = classMatch[1];
        const regex = new RegExp(`class\\s*=\\s*["'][^"']*\\b${escapeRegex(className)}\\b[^"']*["'][^>]*>([^<]+)`, 'i');
        const match = html.match(regex);
        if (match)
            return cleanPrice(match[1]);
    }
    // Handle #id selectors
    const idMatch = selector.match(/^#([a-zA-Z0-9_-]+)$/);
    if (idMatch) {
        const id = idMatch[1];
        const regex = new RegExp(`id\\s*=\\s*["']${escapeRegex(id)}["'][^>]*>([^<]+)`, 'i');
        const match = html.match(regex);
        if (match)
            return cleanPrice(match[1]);
    }
    // Handle element.class selectors
    const elemClassMatch = selector.match(/^([a-zA-Z]+)\.([a-zA-Z0-9_-]+)$/);
    if (elemClassMatch) {
        const [, elem, className] = elemClassMatch;
        const regex = new RegExp(`<${escapeRegex(elem)}[^>]*class\\s*=\\s*["'][^"']*\\b${escapeRegex(className)}\\b[^"']*["'][^>]*>([^<]+)`, 'i');
        const match = html.match(regex);
        if (match)
            return cleanPrice(match[1]);
    }
    // Handle data-attribute selectors
    const dataAttrMatch = selector.match(/\[([a-zA-Z0-9_-]+)(?:=["']?([^"'\]]+)["']?)?\]/);
    if (dataAttrMatch) {
        const [, attr, value] = dataAttrMatch;
        let regex;
        if (value) {
            regex = new RegExp(`${escapeRegex(attr)}\\s*=\\s*["']${escapeRegex(value)}["'][^>]*>([^<]+)`, 'i');
        }
        else {
            regex = new RegExp(`${escapeRegex(attr)}[^>]*>([^<]+)`, 'i');
        }
        const match = html.match(regex);
        if (match)
            return cleanPrice(match[1]);
    }
    return null;
}
function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
function cleanPrice(raw) {
    return raw.trim().replace(/\s+/g, ' ');
}
async function fetchWithCDP(url, selector) {
    let chromeLauncher;
    let CDP;
    try {
        chromeLauncher = await Promise.resolve().then(() => __importStar(require('chrome-launcher')));
    }
    catch {
        return {
            price: null,
            error: 'chrome-launcher not available. Install with: npm i -g chrome-launcher',
            method: 'cdp',
        };
    }
    try {
        CDP = (await Promise.resolve().then(() => __importStar(require('chrome-remote-interface')))).default;
    }
    catch {
        return {
            price: null,
            error: 'chrome-remote-interface not available. Install with: npm i -g chrome-remote-interface',
            method: 'cdp',
        };
    }
    let chrome = null;
    let client = null;
    try {
        chrome = await chromeLauncher.launch({
            chromeFlags: [
                '--headless',
                '--disable-gpu',
                '--no-sandbox',
                '--disable-dev-shm-usage',
            ],
        });
        client = await CDP({ port: chrome.port });
        const { Page, Runtime, DOM } = client;
        await Promise.all([Page.enable(), Runtime.enable(), DOM.enable()]);
        await Page.navigate({ url });
        await Page.loadEventFired();
        // Wait a bit for JS to render
        await new Promise((resolve) => setTimeout(resolve, 2000));
        // Extract text content using the CSS selector
        const result = await Runtime.evaluate({
            expression: `
        (() => {
          const el = document.querySelector(${JSON.stringify(selector)});
          return el ? el.textContent.trim() : null;
        })()
      `,
            returnByValue: true,
        });
        const price = result.result && result.result.value
            ? cleanPrice(result.result.value)
            : null;
        return {
            price,
            error: price ? null : 'Element not found via CDP',
            method: 'cdp',
        };
    }
    finally {
        if (client) {
            try {
                await client.close();
            }
            catch { }
        }
        if (chrome) {
            try {
                await chrome.kill();
            }
            catch { }
        }
    }
}
//# sourceMappingURL=fetcher.js.map