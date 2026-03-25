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
exports.startServer = startServer;
exports.startRecordProxy = startRecordProxy;
exports.generateOpenApiSpec = generateOpenApiSpec;
const http = __importStar(require("http"));
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const https = __importStar(require("https"));
const url = __importStar(require("url"));
const store_1 = require("./store");
const router_1 = require("./router");
const logger_1 = require("./logger");
function startServer(dataFile, options) {
    const resolvedDataFile = path.resolve(dataFile);
    if (!fs.existsSync(resolvedDataFile)) {
        (0, logger_1.logError)(`File not found: ${resolvedDataFile}`);
        process.exit(1);
    }
    let store;
    try {
        store = new store_1.Store(resolvedDataFile);
    }
    catch (err) {
        (0, logger_1.logError)(`Failed to parse JSON file: ${err.message}`);
        process.exit(1);
    }
    // Load custom routes
    let customRoutes = [];
    if (options.routes) {
        const routesFile = path.resolve(options.routes);
        if (!fs.existsSync(routesFile)) {
            (0, logger_1.logError)(`Routes file not found: ${routesFile}`);
            process.exit(1);
        }
        try {
            const routesRaw = fs.readFileSync(routesFile, 'utf-8');
            const parsed = JSON.parse(routesRaw);
            if (Array.isArray(parsed)) {
                customRoutes = parsed;
            }
            else if (parsed.routes && Array.isArray(parsed.routes)) {
                customRoutes = parsed.routes;
            }
            (0, logger_1.logInfo)(`Loaded ${customRoutes.length} custom route(s) from ${routesFile}`);
        }
        catch (err) {
            (0, logger_1.logError)(`Failed to parse routes file: ${err.message}`);
            process.exit(1);
        }
    }
    const server = http.createServer(async (req, res) => {
        await (0, router_1.handleRequest)(req, res, store, customRoutes, options.delay);
    });
    // Hot reload — watch the data file for changes
    if (options.watch !== false) {
        let reloadTimeout = null;
        fs.watch(resolvedDataFile, (eventType) => {
            if (eventType === 'change') {
                // Debounce reloads
                if (reloadTimeout)
                    clearTimeout(reloadTimeout);
                reloadTimeout = setTimeout(() => {
                    try {
                        store.load();
                        (0, logger_1.logInfo)(`Reloaded ${resolvedDataFile}`);
                    }
                    catch (err) {
                        (0, logger_1.logWarn)(`Failed to reload: ${err.message}`);
                    }
                }, 100);
            }
        });
    }
    server.listen(options.port, options.host, () => {
        (0, logger_1.logBanner)(options.port, store.getResources());
        if (options.delay > 0) {
            (0, logger_1.logInfo)(`Artificial delay: ${options.delay}ms`);
        }
        if (options.watch !== false) {
            (0, logger_1.logInfo)(`Watching ${resolvedDataFile} for changes (hot reload enabled)`);
        }
    });
    server.on('error', (err) => {
        if (err.code === 'EADDRINUSE') {
            (0, logger_1.logError)(`Port ${options.port} is already in use`);
        }
        else {
            (0, logger_1.logError)(err.message);
        }
        process.exit(1);
    });
}
function startRecordProxy(targetUrl, options) {
    const output = path.resolve(options.output);
    const recorded = {};
    // Load existing recorded data if file exists
    if (fs.existsSync(output)) {
        try {
            const existing = JSON.parse(fs.readFileSync(output, 'utf-8'));
            Object.assign(recorded, existing);
        }
        catch {
            // ignore
        }
    }
    const parsedTarget = new url.URL(targetUrl);
    const isHttps = parsedTarget.protocol === 'https:';
    const httpModule = isHttps ? https : http;
    const server = http.createServer((clientReq, clientRes) => {
        const startTime = Date.now();
        const method = clientReq.method || 'GET';
        const reqUrl = clientReq.url || '/';
        // Build proxy request options
        const proxyOptions = {
            hostname: parsedTarget.hostname,
            port: parsedTarget.port || (isHttps ? 443 : 80),
            path: reqUrl,
            method: method,
            headers: {
                ...clientReq.headers,
                host: parsedTarget.host,
            },
        };
        const proxyReq = httpModule.request(proxyOptions, (proxyRes) => {
            let responseBody = '';
            proxyRes.on('data', (chunk) => (responseBody += chunk));
            proxyRes.on('end', () => {
                const statusCode = proxyRes.statusCode || 200;
                // Record the response
                const pathSegments = reqUrl.split('?')[0].replace(/^\/|\/$/g, '').split('/');
                const resource = pathSegments[0] || 'root';
                if (!recorded[resource]) {
                    recorded[resource] = [];
                }
                let parsedBody;
                try {
                    parsedBody = JSON.parse(responseBody);
                }
                catch {
                    parsedBody = responseBody;
                }
                // If it's a collection response (array), store items directly
                if (Array.isArray(parsedBody) && method === 'GET' && pathSegments.length === 1) {
                    recorded[resource] = parsedBody;
                }
                else if (typeof parsedBody === 'object' && !Array.isArray(parsedBody) && method === 'GET' && pathSegments.length > 1) {
                    // Single item response — add to collection if not already there
                    const existingIndex = recorded[resource].findIndex((item) => item.id && parsedBody.id && item.id === parsedBody.id);
                    if (existingIndex >= 0) {
                        recorded[resource][existingIndex] = parsedBody;
                    }
                    else {
                        recorded[resource].push(parsedBody);
                    }
                }
                // Save to file
                fs.writeFileSync(output, JSON.stringify(recorded, null, 2), 'utf-8');
                // Forward response to client
                clientRes.writeHead(statusCode, {
                    ...proxyRes.headers,
                    'Access-Control-Allow-Origin': '*',
                });
                clientRes.end(responseBody);
                (0, logger_1.logRequest)(method, reqUrl, statusCode, Date.now() - startTime);
            });
        });
        proxyReq.on('error', (err) => {
            (0, logger_1.logError)(`Proxy error: ${err.message}`);
            clientRes.writeHead(502, { 'Content-Type': 'application/json' });
            clientRes.end(JSON.stringify({ error: 'Bad Gateway', message: err.message }));
        });
        // Forward request body
        clientReq.pipe(proxyReq);
    });
    server.listen(options.port, options.host, () => {
        console.log('');
        (0, logger_1.logInfo)(`Recording proxy started on http://${options.host}:${options.port}`);
        (0, logger_1.logInfo)(`Proxying to ${targetUrl}`);
        (0, logger_1.logInfo)(`Recording responses to ${output}`);
        console.log('');
    });
    server.on('error', (err) => {
        if (err.code === 'EADDRINUSE') {
            (0, logger_1.logError)(`Port ${options.port} is already in use`);
        }
        else {
            (0, logger_1.logError)(err.message);
        }
        process.exit(1);
    });
}
function generateOpenApiSpec(dataFile, outputFile) {
    const resolvedDataFile = path.resolve(dataFile);
    if (!fs.existsSync(resolvedDataFile)) {
        (0, logger_1.logError)(`File not found: ${resolvedDataFile}`);
        process.exit(1);
    }
    let data;
    try {
        const raw = fs.readFileSync(resolvedDataFile, 'utf-8');
        data = JSON.parse(raw);
    }
    catch (err) {
        (0, logger_1.logError)(`Failed to parse JSON: ${err.message}`);
        process.exit(1);
        return;
    }
    const resources = Object.keys(data).filter((k) => Array.isArray(data[k]));
    const spec = {
        openapi: '3.0.3',
        info: {
            title: 'MockAPI',
            description: `Auto-generated from ${path.basename(dataFile)}`,
            version: '1.0.0',
        },
        servers: [{ url: 'http://localhost:3000' }],
        paths: {},
        components: {
            schemas: {},
        },
    };
    for (const resource of resources) {
        const sample = data[resource][0];
        const schemaName = resource.charAt(0).toUpperCase() + resource.slice(1);
        // Generate schema from sample
        const properties = {};
        if (sample && typeof sample === 'object') {
            for (const [key, value] of Object.entries(sample)) {
                if (typeof value === 'number') {
                    properties[key] = { type: Number.isInteger(value) ? 'integer' : 'number' };
                }
                else if (typeof value === 'boolean') {
                    properties[key] = { type: 'boolean' };
                }
                else if (typeof value === 'string') {
                    properties[key] = { type: 'string' };
                }
                else if (Array.isArray(value)) {
                    properties[key] = { type: 'array', items: { type: 'string' } };
                }
                else if (value !== null && typeof value === 'object') {
                    properties[key] = { type: 'object' };
                }
                else {
                    properties[key] = { type: 'string' };
                }
            }
        }
        spec.components.schemas[schemaName] = {
            type: 'object',
            properties,
        };
        // Collection endpoints
        spec.paths[`/${resource}`] = {
            get: {
                summary: `List all ${resource}`,
                tags: [resource],
                parameters: [
                    { name: '_page', in: 'query', schema: { type: 'integer' }, description: 'Page number' },
                    { name: '_limit', in: 'query', schema: { type: 'integer' }, description: 'Items per page' },
                    { name: '_sort', in: 'query', schema: { type: 'string' }, description: 'Sort field' },
                    { name: '_order', in: 'query', schema: { type: 'string', enum: ['asc', 'desc'] }, description: 'Sort order' },
                ],
                responses: {
                    '200': {
                        description: `Array of ${resource}`,
                        content: {
                            'application/json': {
                                schema: {
                                    type: 'array',
                                    items: { $ref: `#/components/schemas/${schemaName}` },
                                },
                            },
                        },
                    },
                },
            },
            post: {
                summary: `Create a new ${resource.replace(/s$/, '')}`,
                tags: [resource],
                requestBody: {
                    required: true,
                    content: {
                        'application/json': {
                            schema: { $ref: `#/components/schemas/${schemaName}` },
                        },
                    },
                },
                responses: {
                    '201': {
                        description: `Created ${resource.replace(/s$/, '')}`,
                        content: {
                            'application/json': {
                                schema: { $ref: `#/components/schemas/${schemaName}` },
                            },
                        },
                    },
                },
            },
        };
        // Item endpoints
        spec.paths[`/${resource}/{id}`] = {
            get: {
                summary: `Get a ${resource.replace(/s$/, '')} by ID`,
                tags: [resource],
                parameters: [
                    { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
                ],
                responses: {
                    '200': {
                        description: `A single ${resource.replace(/s$/, '')}`,
                        content: {
                            'application/json': {
                                schema: { $ref: `#/components/schemas/${schemaName}` },
                            },
                        },
                    },
                    '404': { description: 'Not found' },
                },
            },
            put: {
                summary: `Update a ${resource.replace(/s$/, '')}`,
                tags: [resource],
                parameters: [
                    { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
                ],
                requestBody: {
                    required: true,
                    content: {
                        'application/json': {
                            schema: { $ref: `#/components/schemas/${schemaName}` },
                        },
                    },
                },
                responses: {
                    '200': {
                        description: `Updated ${resource.replace(/s$/, '')}`,
                        content: {
                            'application/json': {
                                schema: { $ref: `#/components/schemas/${schemaName}` },
                            },
                        },
                    },
                    '404': { description: 'Not found' },
                },
            },
            delete: {
                summary: `Delete a ${resource.replace(/s$/, '')}`,
                tags: [resource],
                parameters: [
                    { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
                ],
                responses: {
                    '200': { description: 'Deleted successfully' },
                    '404': { description: 'Not found' },
                },
            },
        };
    }
    const specJson = JSON.stringify(spec, null, 2);
    if (outputFile) {
        const resolvedOutput = path.resolve(outputFile);
        fs.writeFileSync(resolvedOutput, specJson, 'utf-8');
        (0, logger_1.logSuccess)(`OpenAPI spec written to ${resolvedOutput}`);
    }
    else {
        console.log(specJson);
    }
}
