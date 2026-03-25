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
exports.makeRequest = makeRequest;
const dns = __importStar(require("dns"));
const net = __importStar(require("net"));
const tls = __importStar(require("tls"));
const http = __importStar(require("http"));
const https = __importStar(require("https"));
const url_1 = require("url");
function dnsLookup(hostname) {
    return new Promise((resolve, reject) => {
        const start = performance.now();
        dns.lookup(hostname, (err, address) => {
            const duration = performance.now() - start;
            if (err)
                reject(err);
            else
                resolve({ address, duration });
        });
    });
}
function tcpConnect(host, port) {
    return new Promise((resolve, reject) => {
        const start = performance.now();
        const socket = net.createConnection({ host, port }, () => {
            const duration = performance.now() - start;
            resolve({ socket, duration });
        });
        socket.on('error', reject);
    });
}
function tlsConnect(socket, hostname) {
    return new Promise((resolve, reject) => {
        const start = performance.now();
        const tlsSocket = tls.connect({
            socket,
            servername: hostname,
            rejectUnauthorized: true,
        }, () => {
            const duration = performance.now() - start;
            resolve({ tlsSocket, duration });
        });
        tlsSocket.on('error', reject);
    });
}
function sendRequest(socket, method, path, hostname, headers, body, isHttps = true) {
    return new Promise((resolve, reject) => {
        const mod = isHttps ? https : http;
        const reqStart = performance.now();
        let firstByteTime = 0;
        const req = (isHttps ? https : http).request({
            method,
            path,
            hostname,
            headers: {
                'Host': hostname,
                'User-Agent': 'httpstat-cli/1.0.0',
                'Accept': '*/*',
                ...headers,
            },
            createConnection: () => socket,
        }, (res) => {
            firstByteTime = performance.now();
            const serverProcessing = firstByteTime - reqStart;
            const chunks = [];
            res.on('data', (chunk) => {
                chunks.push(chunk);
            });
            res.on('end', () => {
                const contentTransfer = performance.now() - firstByteTime;
                const responseBody = Buffer.concat(chunks).toString('utf-8');
                const responseHeaders = {};
                for (const [key, value] of Object.entries(res.headers)) {
                    responseHeaders[key] = Array.isArray(value) ? value.join(', ') : (value || '');
                }
                resolve({
                    statusCode: res.statusCode || 0,
                    statusText: res.statusMessage || '',
                    headers: responseHeaders,
                    body: responseBody,
                    serverProcessing,
                    contentTransfer,
                });
            });
            res.on('error', reject);
        });
        req.on('error', reject);
        if (body) {
            req.write(body);
        }
        req.end();
    });
}
async function makeRequest(url, method = 'GET', headers = {}, body, follow = false) {
    const parsed = new url_1.URL(url);
    const isHttps = parsed.protocol === 'https:';
    const port = parsed.port ? parseInt(parsed.port) : (isHttps ? 443 : 80);
    const hostname = parsed.hostname;
    const path = parsed.pathname + parsed.search;
    const globalStart = performance.now();
    // DNS Lookup
    const dnsStart = performance.now();
    const dnsResult = await dnsLookup(hostname);
    const dnsEnd = performance.now();
    const dnsTime = dnsResult.duration;
    // TCP Connect
    const tcpStart = performance.now();
    const tcpResult = await tcpConnect(dnsResult.address, port);
    const tcpEnd = performance.now();
    const tcpTime = tcpResult.duration;
    let finalSocket = tcpResult.socket;
    let tlsTime = 0;
    let tlsStart = tcpEnd;
    let tlsEnd = tcpEnd;
    // TLS Handshake (only for HTTPS)
    if (isHttps) {
        tlsStart = performance.now();
        const tlsResult = await tlsConnect(tcpResult.socket, hostname);
        tlsEnd = performance.now();
        tlsTime = tlsResult.duration;
        finalSocket = tlsResult.tlsSocket;
    }
    // Send Request & Receive Response
    const serverStart = performance.now();
    const response = await sendRequest(finalSocket, method, path, hostname, headers, body, isHttps);
    const serverEnd = serverStart + response.serverProcessing;
    const transferStart = serverEnd;
    const transferEnd = transferStart + response.contentTransfer;
    const totalTime = performance.now() - globalStart;
    // Clean up
    finalSocket.destroy();
    const result = {
        url,
        method,
        statusCode: response.statusCode,
        statusText: response.statusText,
        headers: response.headers,
        timing: {
            dnsLookup: dnsTime,
            tcpConnect: tcpTime,
            tlsHandshake: tlsTime,
            serverProcessing: response.serverProcessing,
            contentTransfer: response.contentTransfer,
            total: totalTime,
            dnsStart: dnsStart - globalStart,
            dnsEnd: dnsEnd - globalStart,
            tcpStart: tcpStart - globalStart,
            tcpEnd: tcpEnd - globalStart,
            tlsStart: tlsStart - globalStart,
            tlsEnd: tlsEnd - globalStart,
            serverStart: serverStart - globalStart,
            serverEnd: serverEnd - globalStart,
            transferStart: transferStart - globalStart,
            transferEnd: transferEnd - globalStart,
        },
        body: response.body,
        bodySize: Buffer.byteLength(response.body),
        redirectChain: [],
        ip: dnsResult.address,
    };
    // Handle redirects
    if (follow && response.statusCode >= 300 && response.statusCode < 400 && response.headers['location']) {
        const redirectUrl = new url_1.URL(response.headers['location'], url).toString();
        const redirectEntry = {
            url,
            statusCode: response.statusCode,
            location: response.headers['location'],
            timing: totalTime,
        };
        const nextResult = await makeRequest(redirectUrl, method, headers, body, follow);
        nextResult.redirectChain = [redirectEntry, ...nextResult.redirectChain];
        return nextResult;
    }
    return result;
}
//# sourceMappingURL=request.js.map