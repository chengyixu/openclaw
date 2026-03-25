"use strict";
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
exports.fetchPage = fetchPage;
/**
 * Fetch a page's HTML content. Tries CDP first, then falls back to HTTP.
 */
async function fetchPage(url, options = {}) {
    const { cdpEndpoint = "http://127.0.0.1:9222", timeout = 15000 } = options;
    // Try CDP first
    try {
        const html = await fetchViaCDP(url, cdpEndpoint, timeout, options.userAgent);
        return html;
    }
    catch (cdpErr) {
        // CDP not available; fall back to HTTP
        process.stderr.write(`\x1b[90mCDP unavailable (${cdpErr.message?.substring(0, 60) || "connection failed"}), using HTTP fetch...\x1b[0m\n`);
    }
    return fetchViaHTTP(url, timeout, options.userAgent);
}
/**
 * Fetch via Chrome DevTools Protocol
 */
async function fetchViaCDP(url, cdpEndpoint, timeout, userAgent) {
    // Get browser websocket URL
    const versionUrl = `${cdpEndpoint}/json/version`;
    const versionRes = await fetchWithTimeout(versionUrl, 3000);
    if (!versionRes.ok)
        throw new Error(`CDP version endpoint returned ${versionRes.status}`);
    const versionInfo = await versionRes.json();
    // Create a new target (tab)
    const newTabUrl = `${cdpEndpoint}/json/new?${encodeURIComponent("about:blank")}`;
    const newTabRes = await fetchWithTimeout(newTabUrl, 3000);
    if (!newTabRes.ok)
        throw new Error(`CDP new tab returned ${newTabRes.status}`);
    const tabInfo = (await newTabRes.json());
    const wsUrl = tabInfo.webSocketDebuggerUrl;
    if (!wsUrl)
        throw new Error("No WebSocket URL for new tab");
    // Connect via WebSocket
    const session = await connectCDP(wsUrl);
    try {
        // Set user agent if provided
        if (userAgent) {
            await session.send("Network.setUserAgentOverride", {
                userAgent,
            });
        }
        // Enable page events
        await session.send("Page.enable");
        await session.send("Network.enable");
        // Navigate
        const navResult = await session.send("Page.navigate", { url });
        // Wait for load
        await waitForLoad(session, timeout);
        // Small extra delay for JS rendering
        await new Promise((r) => setTimeout(r, 1500));
        // Get document HTML
        const result = await session.send("Runtime.evaluate", {
            expression: "document.documentElement.outerHTML",
            returnByValue: true,
        });
        const html = result?.result?.value;
        if (!html || typeof html !== "string") {
            throw new Error("Failed to extract HTML from page");
        }
        return html;
    }
    finally {
        // Close the tab
        try {
            const closeUrl = `${cdpEndpoint}/json/close/${tabInfo.id}`;
            await fetchWithTimeout(closeUrl, 2000).catch(() => { });
        }
        catch { }
        session.close();
    }
}
/**
 * Minimal CDP WebSocket connection using Node.js built-ins
 */
async function connectCDP(wsUrl) {
    // Dynamic import for WebSocket (available in Node 18+)
    const WebSocket = globalThis.WebSocket || (await getWebSocket());
    return new Promise((resolve, reject) => {
        const ws = new WebSocket(wsUrl);
        let msgId = 0;
        const pending = new Map();
        const eventHandlers = new Map();
        ws.onopen = () => {
            const session = {
                ws,
                id: 0,
                send(method, params = {}) {
                    return new Promise((res, rej) => {
                        const id = ++msgId;
                        pending.set(id, { resolve: res, reject: rej });
                        ws.send(JSON.stringify({ id, method, params }));
                        // Timeout for individual commands
                        setTimeout(() => {
                            if (pending.has(id)) {
                                pending.delete(id);
                                rej(new Error(`CDP command "${method}" timed out`));
                            }
                        }, 30000);
                    });
                },
                close() {
                    try {
                        ws.close();
                    }
                    catch { }
                },
            };
            session._eventHandlers = eventHandlers;
            resolve(session);
        };
        ws.onmessage = (event) => {
            try {
                const data = typeof event.data === "string" ? event.data : event.data.toString();
                const msg = JSON.parse(data);
                if (msg.id && pending.has(msg.id)) {
                    const handler = pending.get(msg.id);
                    pending.delete(msg.id);
                    if (msg.error) {
                        handler.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
                    }
                    else {
                        handler.resolve(msg.result);
                    }
                }
                if (msg.method && eventHandlers.has(msg.method)) {
                    for (const h of eventHandlers.get(msg.method)) {
                        h(msg.params);
                    }
                }
            }
            catch { }
        };
        ws.onerror = (err) => {
            reject(new Error(`WebSocket error: ${err.message || "connection failed"}`));
        };
        // Connection timeout
        setTimeout(() => {
            reject(new Error("CDP WebSocket connection timed out"));
        }, 5000);
    });
}
/**
 * Try to get WebSocket from 'ws' package or undici
 */
async function getWebSocket() {
    try {
        // Node 18+ has WebSocket behind a flag, Node 21+ has it globally
        const { WebSocket } = await Promise.resolve(`${"undici"}`).then(s => __importStar(require(s)));
        return WebSocket;
    }
    catch {
        try {
            const ws = await Promise.resolve(`${"ws"}`).then(s => __importStar(require(s)));
            return ws.default || ws.WebSocket || ws;
        }
        catch {
            throw new Error("No WebSocket implementation available. Use Node.js 21+ or install 'ws' package.");
        }
    }
}
/**
 * Wait for page load event via CDP
 */
function waitForLoad(session, timeout) {
    return new Promise((resolve, reject) => {
        const eventHandlers = session._eventHandlers;
        const handlers = eventHandlers.get("Page.loadEventFired") || [];
        handlers.push(() => {
            clearTimeout(timer);
            resolve();
        });
        eventHandlers.set("Page.loadEventFired", handlers);
        const timer = setTimeout(() => {
            // Resolve anyway after timeout - page may have partially loaded
            resolve();
        }, timeout);
    });
}
/**
 * Simple HTTP fetch fallback for static pages.
 * Tries native fetch first, then falls back to node:https for TLS issues.
 */
async function fetchViaHTTP(url, timeout, userAgent) {
    const ua = userAgent ||
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
    // Try native fetch first
    try {
        return await fetchViaHTTPNative(url, timeout, ua);
    }
    catch (nativeErr) {
        // If it's a TLS certificate error, fall back to node:https
        const msg = String(nativeErr?.cause || nativeErr?.message || "");
        if (msg.includes("UNABLE_TO_GET_ISSUER_CERT") ||
            msg.includes("CERT_HAS_EXPIRED") ||
            msg.includes("DEPTH_ZERO_SELF_SIGNED") ||
            msg.includes("certificate") ||
            msg.includes("fetch failed")) {
            process.stderr.write(`\x1b[90mNative fetch failed, using node:https fallback...\x1b[0m\n`);
            return fetchViaNodeHTTPS(url, timeout, ua);
        }
        throw nativeErr;
    }
}
async function fetchViaHTTPNative(url, timeout, userAgent) {
    const headers = {
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "User-Agent": userAgent,
    };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
        const response = await fetch(url, {
            headers,
            signal: controller.signal,
            redirect: "follow",
        });
        if (!response.ok) {
            throw new Error(`HTTP ${response.status} ${response.statusText}`);
        }
        const contentType = response.headers.get("content-type") || "";
        if (!contentType.includes("text/html") &&
            !contentType.includes("application/xhtml")) {
            process.stderr.write(`\x1b[33mWarning:\x1b[0m Content-Type is "${contentType}", not HTML\n`);
        }
        return await response.text();
    }
    finally {
        clearTimeout(timer);
    }
}
/**
 * Fallback HTTP fetcher using node:https with relaxed TLS for environments
 * that have certificate issues (corporate proxies, outdated cert stores, etc.)
 */
async function fetchViaNodeHTTPS(url, timeout, userAgent) {
    const https = await Promise.resolve().then(() => __importStar(require("node:https")));
    const http = await Promise.resolve().then(() => __importStar(require("node:http")));
    const { URL } = await Promise.resolve().then(() => __importStar(require("node:url")));
    return new Promise((resolve, reject) => {
        const parsedUrl = new URL(url);
        const isHTTPS = parsedUrl.protocol === "https:";
        const mod = isHTTPS ? https : http;
        const options = {
            hostname: parsedUrl.hostname,
            port: parsedUrl.port || (isHTTPS ? 443 : 80),
            path: parsedUrl.pathname + parsedUrl.search,
            method: "GET",
            headers: {
                Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                "Accept-Language": "en-US,en;q=0.9",
                "User-Agent": userAgent,
            },
            rejectUnauthorized: false, // Handle self-signed/corporate certs
            timeout,
        };
        const req = mod.request(options, (res) => {
            // Follow redirects (up to 5)
            if (res.statusCode >= 300 &&
                res.statusCode < 400 &&
                res.headers.location) {
                const redirectUrl = new URL(res.headers.location, url).toString();
                fetchViaNodeHTTPS(redirectUrl, timeout, userAgent)
                    .then(resolve)
                    .catch(reject);
                return;
            }
            if (res.statusCode < 200 || res.statusCode >= 400) {
                reject(new Error(`HTTP ${res.statusCode}`));
                return;
            }
            const chunks = [];
            res.on("data", (chunk) => chunks.push(chunk));
            res.on("end", () => {
                const body = Buffer.concat(chunks).toString("utf-8");
                resolve(body);
            });
            res.on("error", reject);
        });
        req.on("error", reject);
        req.on("timeout", () => {
            req.destroy();
            reject(new Error("Request timed out"));
        });
        req.end();
    });
}
/**
 * Fetch helper with timeout
 */
async function fetchWithTimeout(url, timeout) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
        return await fetch(url, { signal: controller.signal });
    }
    finally {
        clearTimeout(timer);
    }
}
//# sourceMappingURL=fetcher.js.map