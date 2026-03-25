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
exports.startReplayer = startReplayer;
const http = __importStar(require("node:http"));
const fs = __importStar(require("node:fs"));
const path = __importStar(require("node:path"));
const colors_1 = require("./colors");
function loadRecordings(dir) {
    const map = new Map();
    const absDir = path.resolve(dir);
    if (!fs.existsSync(absDir)) {
        console.error(colors_1.c.red(`Directory not found: ${absDir}`));
        process.exit(1);
    }
    const files = fs.readdirSync(absDir).filter(f => f.endsWith('.json'));
    for (const file of files) {
        try {
            const content = fs.readFileSync(path.join(absDir, file), 'utf-8');
            const rec = JSON.parse(content);
            const key = `${rec.method}:${rec.path}`;
            // Later recordings overwrite earlier ones (last wins)
            map.set(key, rec);
        }
        catch {
            console.warn(colors_1.c.yellow(`  Warning: could not parse ${file}, skipping`));
        }
    }
    return map;
}
function addCorsHeaders(res) {
    res.setHeader('access-control-allow-origin', '*');
    res.setHeader('access-control-allow-methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD');
    res.setHeader('access-control-allow-headers', '*');
    res.setHeader('access-control-max-age', '86400');
}
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}
function startReplayer(opts) {
    const recordings = loadRecordings(opts.dir);
    console.log('');
    console.log(`  ${colors_1.c.bgCyan(' api-mock ')} ${colors_1.c.bold('REPLAY mode')}`);
    console.log('');
    console.log(`  ${colors_1.c.dim('Server:')}     http://localhost:${opts.port}`);
    console.log(`  ${colors_1.c.dim('Recordings:')} ${path.resolve(opts.dir)}/`);
    console.log(`  ${colors_1.c.dim('Loaded:')}     ${recordings.size} endpoint(s)`);
    if (opts.delay > 0)
        console.log(`  ${colors_1.c.dim('Delay:')}      ${opts.delay}ms`);
    if (opts.failRate > 0)
        console.log(`  ${colors_1.c.dim('Fail rate:')}  ${(opts.failRate * 100).toFixed(0)}%`);
    console.log(`  ${colors_1.c.dim('CORS:')}       ${opts.cors ? 'enabled' : 'disabled'}`);
    console.log('');
    // List loaded endpoints
    for (const [key] of recordings) {
        const [method, p] = key.split(':');
        console.log(`  ${colors_1.c.dim('  -')} ${(0, colors_1.methodColor)(method.padEnd(7))} ${p}`);
    }
    console.log('');
    const server = http.createServer(async (req, res) => {
        const method = req.method || 'GET';
        const rawUrl = req.url || '/';
        const parsedUrl = new URL(rawUrl, 'http://localhost');
        const urlPath = parsedUrl.pathname;
        console.log(`${colors_1.c.gray(new Date().toISOString())} ${colors_1.c.dim('-->')} ${(0, colors_1.methodColor)(method.padEnd(7))} ${rawUrl}`);
        // CORS preflight
        if (opts.cors) {
            addCorsHeaders(res);
            if (method === 'OPTIONS') {
                res.writeHead(204);
                res.end();
                console.log(`${colors_1.c.gray(new Date().toISOString())} ${colors_1.c.dim('<--')} ${(0, colors_1.statusColor)(204)} ${colors_1.c.dim('(preflight)')}`);
                return;
            }
        }
        // Simulate delay
        if (opts.delay > 0) {
            await sleep(opts.delay);
        }
        // Random failure simulation
        if (opts.failRate > 0 && Math.random() < opts.failRate) {
            console.log(`${colors_1.c.gray(new Date().toISOString())} ${colors_1.c.dim('<--')} ${(0, colors_1.statusColor)(500)} ${colors_1.c.dim('(simulated failure)')}`);
            res.writeHead(500, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ error: 'simulated_failure', message: 'Random failure triggered by --fail-rate' }));
            return;
        }
        // Look up recording
        const key = `${method}:${urlPath}`;
        const recording = recordings.get(key);
        if (!recording) {
            console.log(`${colors_1.c.gray(new Date().toISOString())} ${colors_1.c.dim('<--')} ${(0, colors_1.statusColor)(404)} ${colors_1.c.dim('(no recording found)')}`);
            res.writeHead(404, { 'content-type': 'application/json' });
            res.end(JSON.stringify({
                error: 'not_found',
                message: `No recording for ${method} ${urlPath}`,
                available: Array.from(recordings.keys()),
            }));
            return;
        }
        // Serve the recorded response
        const skipHeaders = new Set(['transfer-encoding', 'content-encoding']);
        for (const [hKey, hVal] of Object.entries(recording.responseHeaders)) {
            if (!skipHeaders.has(hKey.toLowerCase())) {
                res.setHeader(hKey, hVal);
            }
        }
        if (opts.cors) {
            addCorsHeaders(res);
        }
        const body = Buffer.from(recording.responseBody, 'utf-8');
        res.setHeader('content-length', body.length);
        res.writeHead(recording.statusCode);
        res.end(body);
        console.log(`${colors_1.c.gray(new Date().toISOString())} ${colors_1.c.dim('<--')} ${(0, colors_1.statusColor)(recording.statusCode)} ${colors_1.c.dim(`${opts.delay}ms`)}`);
    });
    server.listen(opts.port, () => {
        console.log(`  ${colors_1.c.dim('Press Ctrl+C to stop.')}`);
        console.log('');
    });
    return server;
}
//# sourceMappingURL=replayer.js.map