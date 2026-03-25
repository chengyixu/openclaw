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
exports.executeRequest = executeRequest;
exports.executeAll = executeAll;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const variables_1 = require("./variables");
const formatter_1 = require("./formatter");
async function executeRequest(request, ctx, responseMap, options) {
    // Substitute variables in URL, headers, and body
    let url = (0, variables_1.substituteVariables)(request.url, ctx);
    url = (0, variables_1.resolveResponseRef)(url, responseMap);
    const headers = {};
    for (const [key, value] of Object.entries(request.headers)) {
        const resolvedValue = (0, variables_1.resolveResponseRef)((0, variables_1.substituteVariables)(value, ctx), responseMap);
        headers[(0, variables_1.substituteVariables)(key, ctx)] = resolvedValue;
    }
    let body = request.body;
    if (body) {
        body = (0, variables_1.substituteVariables)(body, ctx);
        body = (0, variables_1.resolveResponseRef)(body, responseMap);
    }
    // Dry run / curl export
    if (options.dryRun) {
        const curl = (0, formatter_1.formatCurl)(request.method, url, headers, body);
        console.log(curl);
        console.log('');
        return { request };
    }
    // Execute
    const startTime = performance.now();
    try {
        const fetchOptions = {
            method: request.method,
            headers,
        };
        if (body && !['GET', 'HEAD'].includes(request.method)) {
            fetchOptions.body = body;
        }
        const response = await fetch(url, fetchOptions);
        const endTime = performance.now();
        const timing = Math.round(endTime - startTime);
        const responseBody = await response.text();
        const size = new TextEncoder().encode(responseBody).length;
        // Collect response headers
        const responseHeaders = {};
        response.headers.forEach((value, key) => {
            responseHeaders[key] = value;
        });
        const formatted = {
            status: response.status,
            statusText: response.statusText,
            headers: responseHeaders,
            body: responseBody,
            timing,
            size,
        };
        // Parse body for chaining
        let parsedBody = responseBody;
        try {
            parsedBody = JSON.parse(responseBody);
        }
        catch {
            // Not JSON, keep as string
        }
        // Store in response map for chaining
        // Use a sanitized name as key
        const reqKey = request.name
            .replace(/[^a-zA-Z0-9_]/g, '_')
            .replace(/_+/g, '_')
            .replace(/^_|_$/g, '')
            .toLowerCase();
        responseMap.set(reqKey, parsedBody);
        // Also store by original name
        responseMap.set(request.name, parsedBody);
        // Print formatted response
        console.log((0, formatter_1.formatResponse)(request.name, request.method, url, formatted, options.showHeaders));
        // Save to file if output dir specified
        if (options.outputDir) {
            saveResponse(request, url, formatted, options.outputDir);
        }
        return { request, response: formatted, parsedBody };
    }
    catch (error) {
        const endTime = performance.now();
        const timing = Math.round(endTime - startTime);
        console.error(`\x1b[31mError executing ${request.method} ${url}\x1b[0m`);
        console.error(`\x1b[31m${error.message}\x1b[0m`);
        if (error.cause) {
            console.error(`\x1b[90m${error.cause.message || error.cause}\x1b[0m`);
        }
        console.error(`\x1b[90mTiming: ${timing}ms\x1b[0m\n`);
        return { request, error: error.message };
    }
}
function saveResponse(request, url, response, outputDir) {
    if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
    }
    const safeName = request.name
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .replace(/_+/g, '_')
        .substring(0, 80);
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `${safeName}_${timestamp}`;
    // Determine extension from content type
    const contentType = Object.entries(response.headers)
        .find(([k]) => k.toLowerCase() === 'content-type')?.[1] || '';
    let ext = '.txt';
    if (contentType.includes('json'))
        ext = '.json';
    else if (contentType.includes('xml'))
        ext = '.xml';
    else if (contentType.includes('html'))
        ext = '.html';
    const filePath = path.join(outputDir, `${filename}${ext}`);
    // Format content
    let content = '';
    content += `# ${request.method} ${url}\n`;
    content += `# Status: ${response.status} ${response.statusText}\n`;
    content += `# Timing: ${response.timing}ms\n`;
    content += `# Size: ${response.size} bytes\n`;
    content += `# Date: ${new Date().toISOString()}\n\n`;
    // Pretty-print JSON
    if (ext === '.json') {
        try {
            content += JSON.stringify(JSON.parse(response.body), null, 2);
        }
        catch {
            content += response.body;
        }
    }
    else {
        content += response.body;
    }
    fs.writeFileSync(filePath, content, 'utf-8');
    console.log(`\x1b[90mSaved to: ${filePath}\x1b[0m\n`);
}
async function executeAll(requests, ctx, options) {
    const results = [];
    const responseMap = new Map();
    for (const request of requests) {
        const result = await executeRequest(request, ctx, responseMap, options);
        results.push(result);
        // Update response variables in context for variable substitution
        if (result.parsedBody !== undefined) {
            const reqKey = request.name
                .replace(/[^a-zA-Z0-9_]/g, '_')
                .replace(/_+/g, '_')
                .replace(/^_|_$/g, '')
                .toLowerCase();
            ctx.responseVariables[reqKey] = result.parsedBody;
        }
    }
    return results;
}
//# sourceMappingURL=executor.js.map