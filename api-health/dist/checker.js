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
exports.checkEndpoint = checkEndpoint;
exports.checkMultipleEndpoints = checkMultipleEndpoints;
const https = __importStar(require("https"));
const http = __importStar(require("http"));
const tls = __importStar(require("tls"));
const url_1 = require("url");
function getSSLInfo(hostname, port) {
    return new Promise((resolve) => {
        try {
            const socket = tls.connect({
                host: hostname,
                port: port,
                servername: hostname,
                rejectUnauthorized: false,
            }, () => {
                try {
                    const cert = socket.getPeerCertificate();
                    if (!cert || !cert.valid_from) {
                        socket.destroy();
                        resolve(null);
                        return;
                    }
                    const validFrom = new Date(cert.valid_from);
                    const validTo = new Date(cert.valid_to);
                    const now = new Date();
                    const daysUntilExpiry = Math.floor((validTo.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
                    const info = {
                        issuer: typeof cert.issuer === 'object'
                            ? cert.issuer.O || cert.issuer.CN || JSON.stringify(cert.issuer)
                            : String(cert.issuer),
                        subject: typeof cert.subject === 'object'
                            ? cert.subject.CN || JSON.stringify(cert.subject)
                            : String(cert.subject),
                        validFrom,
                        validTo,
                        daysUntilExpiry,
                        protocol: socket.getProtocol() || 'unknown',
                        fingerprint: cert.fingerprint || 'unknown',
                    };
                    socket.destroy();
                    resolve(info);
                }
                catch {
                    socket.destroy();
                    resolve(null);
                }
            });
            socket.on('error', () => {
                socket.destroy();
                resolve(null);
            });
            socket.setTimeout(5000, () => {
                socket.destroy();
                resolve(null);
            });
        }
        catch {
            resolve(null);
        }
    });
}
async function checkEndpoint(url, options = {}) {
    const { timeout = 10000, method = 'GET', headers: customHeaders = {}, followRedirects = true, } = options;
    const startTime = Date.now();
    const parsedUrl = new url_1.URL(url);
    const isHttps = parsedUrl.protocol === 'https:';
    const lib = isHttps ? https : http;
    const result = {
        url,
        status: null,
        statusText: '',
        responseTime: 0,
        contentLength: null,
        headers: {},
        ssl: null,
        error: null,
        timestamp: new Date(),
    };
    // Get SSL info for HTTPS URLs
    if (isHttps) {
        const port = parsedUrl.port ? parseInt(parsedUrl.port) : 443;
        result.ssl = await getSSLInfo(parsedUrl.hostname, port);
    }
    return new Promise((resolve) => {
        const requestOptions = {
            method,
            hostname: parsedUrl.hostname,
            port: parsedUrl.port || (isHttps ? 443 : 80),
            path: parsedUrl.pathname + parsedUrl.search,
            headers: {
                'User-Agent': 'api-health-cli/1.0.0',
                ...customHeaders,
            },
            timeout,
            rejectUnauthorized: false,
        };
        const req = lib.request(requestOptions, (res) => {
            result.status = res.statusCode || null;
            result.statusText = res.statusMessage || '';
            result.headers = Object.fromEntries(Object.entries(res.headers).map(([k, v]) => [k, String(v)]));
            if (res.headers['content-length']) {
                result.contentLength = parseInt(res.headers['content-length']);
            }
            // Handle redirects
            if (followRedirects &&
                res.statusCode &&
                res.statusCode >= 300 &&
                res.statusCode < 400 &&
                res.headers.location) {
                let redirectUrl = res.headers.location;
                if (redirectUrl.startsWith('/')) {
                    redirectUrl = `${parsedUrl.protocol}//${parsedUrl.host}${redirectUrl}`;
                }
                res.resume();
                result.responseTime = Date.now() - startTime;
                // Don't follow, just note the redirect
                result.statusText = `Redirect -> ${redirectUrl}`;
                resolve(result);
                return;
            }
            let body = '';
            res.on('data', (chunk) => {
                body += chunk;
            });
            res.on('end', () => {
                result.responseTime = Date.now() - startTime;
                if (!result.contentLength) {
                    result.contentLength = Buffer.byteLength(body);
                }
                resolve(result);
            });
        });
        req.on('error', (err) => {
            result.responseTime = Date.now() - startTime;
            result.error = err.message;
            resolve(result);
        });
        req.on('timeout', () => {
            result.responseTime = Date.now() - startTime;
            result.error = `Timeout after ${timeout}ms`;
            req.destroy();
            resolve(result);
        });
        req.end();
    });
}
async function checkMultipleEndpoints(urls, options = {}, concurrency = 5) {
    const results = [];
    const queue = [...urls];
    async function worker() {
        while (queue.length > 0) {
            const url = queue.shift();
            if (url) {
                const result = await checkEndpoint(url, options);
                results.push(result);
            }
        }
    }
    const workers = Array.from({ length: Math.min(concurrency, urls.length) }, () => worker());
    await Promise.all(workers);
    // Sort by original order
    return urls.map((url) => results.find((r) => r.url === url));
}
//# sourceMappingURL=checker.js.map