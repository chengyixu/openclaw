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
exports.startRecorder = startRecorder;
const http = __importStar(require("node:http"));
const fs = __importStar(require("node:fs"));
const path = __importStar(require("node:path"));
const node_url_1 = require("node:url");
const colors_1 = require("./colors");
function sanitizeFilename(str) {
    return str.replace(/[^a-zA-Z0-9_\-]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
}
function collectBody(stream) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        stream.on('data', (chunk) => chunks.push(chunk));
        stream.on('end', () => resolve(Buffer.concat(chunks)));
        stream.on('error', reject);
    });
}
function startRecorder(opts) {
    const targetUrl = new node_url_1.URL(opts.target);
    const outDir = path.resolve(opts.output);
    fs.mkdirSync(outDir, { recursive: true });
    let counter = 0;
    const server = http.createServer(async (req, res) => {
        const startTime = Date.now();
        const method = req.method || 'GET';
        const urlPath = req.url || '/';
        console.log(`${colors_1.c.gray(new Date().toISOString())} ${colors_1.c.dim('-->')} ${(0, colors_1.methodColor)(method.padEnd(7))} ${urlPath}`);
        try {
            const reqBody = await collectBody(req);
            // Build the upstream URL
            const upstream = new node_url_1.URL(urlPath, opts.target);
            // Forward the request using native fetch
            const fwdHeaders = {};
            for (const [key, val] of Object.entries(req.headers)) {
                if (key === 'host' || key === 'connection')
                    continue;
                if (val)
                    fwdHeaders[key] = Array.isArray(val) ? val.join(', ') : val;
            }
            fwdHeaders['host'] = targetUrl.host;
            const upstreamRes = await fetch(upstream.toString(), {
                method,
                headers: fwdHeaders,
                body: ['GET', 'HEAD'].includes(method) ? undefined : reqBody.length > 0 ? reqBody : undefined,
                redirect: 'follow',
            });
            const resBody = Buffer.from(await upstreamRes.arrayBuffer());
            const latencyMs = Date.now() - startTime;
            // Build response headers object
            const responseHeaders = {};
            upstreamRes.headers.forEach((val, key) => {
                responseHeaders[key] = val;
            });
            // Parse query params
            const parsedUrl = new node_url_1.URL(urlPath, 'http://localhost');
            const query = {};
            parsedUrl.searchParams.forEach((val, key) => {
                query[key] = val;
            });
            // Build the recording
            const recording = {
                method,
                path: parsedUrl.pathname,
                query,
                requestHeaders: fwdHeaders,
                requestBody: reqBody.length > 0 ? reqBody.toString('utf-8') : null,
                statusCode: upstreamRes.status,
                responseHeaders,
                responseBody: resBody.toString('utf-8'),
                timestamp: new Date().toISOString(),
                latencyMs,
            };
            // Save to file
            counter++;
            const filename = `${String(counter).padStart(4, '0')}_${method}_${sanitizeFilename(parsedUrl.pathname)}.json`;
            const filepath = path.join(outDir, filename);
            fs.writeFileSync(filepath, JSON.stringify(recording, null, 2));
            console.log(`${colors_1.c.gray(new Date().toISOString())} ${colors_1.c.dim('<--')} ${(0, colors_1.statusColor)(upstreamRes.status)} ${colors_1.c.dim(`${latencyMs}ms`)} ${colors_1.c.dim(`-> ${filename}`)}`);
            // Send response to client
            // Filter out problematic headers
            const skipHeaders = new Set(['transfer-encoding', 'content-encoding', 'content-length']);
            for (const [key, val] of Object.entries(responseHeaders)) {
                if (!skipHeaders.has(key.toLowerCase())) {
                    res.setHeader(key, val);
                }
            }
            res.setHeader('content-length', resBody.length);
            res.writeHead(upstreamRes.status);
            res.end(resBody);
        }
        catch (err) {
            const latencyMs = Date.now() - startTime;
            console.log(`${colors_1.c.gray(new Date().toISOString())} ${colors_1.c.dim('<--')} ${colors_1.c.bgRed(' ERR ')} ${colors_1.c.dim(`${latencyMs}ms`)} ${colors_1.c.red(err.message)}`);
            res.writeHead(502, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ error: 'proxy_error', message: err.message }));
        }
    });
    server.listen(opts.port, () => {
        console.log('');
        console.log(`  ${colors_1.c.bgCyan(' api-mock ')} ${colors_1.c.bold('RECORD mode')}`);
        console.log('');
        console.log(`  ${colors_1.c.dim('Proxy:')}    http://localhost:${opts.port}`);
        console.log(`  ${colors_1.c.dim('Target:')}   ${opts.target}`);
        console.log(`  ${colors_1.c.dim('Saving:')}   ${outDir}/`);
        console.log('');
        console.log(`  ${colors_1.c.dim('Send requests to the proxy. Press Ctrl+C to stop.')}`);
        console.log('');
    });
    return server;
}
//# sourceMappingURL=recorder.js.map