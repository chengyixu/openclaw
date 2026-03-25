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
exports.detectFramework = detectFramework;
exports.scanDirectory = scanDirectory;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const glob_1 = require("glob");
// Express patterns:
//   router.get('/path', middleware, handler)
//   app.post('/path', handler)
//   router.route('/path').get(handler).post(handler)
const EXPRESS_ROUTE_REGEX = /(?:router|app|route)\s*\.\s*(get|post|put|patch|delete|options|head|all)\s*\(\s*['"`]([^'"`]+)['"`]\s*(?:,\s*([\w\s,]+?))?(?:\s*,\s*(?:async\s*)?\(|\s*\))/gi;
// Express router.route() chaining
const EXPRESS_ROUTE_CHAIN_REGEX = /(?:router|app)\s*\.\s*route\s*\(\s*['"`]([^'"`]+)['"`]\s*\)\s*((?:\.\s*(?:get|post|put|patch|delete|options|head)\s*\([^)]*\)\s*)+)/gi;
const CHAIN_METHOD_REGEX = /\.\s*(get|post|put|patch|delete|options|head)\s*\(\s*([^)]*)\)/gi;
// Fastify patterns:
//   fastify.get('/path', opts, handler)
//   fastify.route({ method: 'GET', url: '/path', handler })
const FASTIFY_ROUTE_REGEX = /(?:fastify|server|app|instance)\s*\.\s*(get|post|put|patch|delete|options|head)\s*\(\s*['"`]([^'"`]+)['"`]\s*(?:,\s*([\w\s,]+?))?(?:\s*,\s*(?:async\s*)?\(|\s*\))/gi;
const FASTIFY_ROUTE_OBJ_REGEX = /(?:fastify|server|app|instance)\s*\.\s*route\s*\(\s*\{[^}]*method\s*:\s*['"`](\w+)['"`][^}]*url\s*:\s*['"`]([^'"`]+)['"`][^}]*\}/gi;
// Koa patterns:
//   router.get('/path', handler)
//   router.prefix('/api')
const KOA_ROUTE_REGEX = /router\s*\.\s*(get|post|put|patch|delete|options|head|all)\s*\(\s*['"`]([^'"`]+)['"`]\s*(?:,\s*([\w\s,]+?))?(?:\s*,\s*(?:async\s*)?\(|\s*\))/gi;
// TypeScript type/interface extraction
const TS_INTERFACE_REGEX = /(?:interface|type)\s+(\w+)\s*(?:=\s*)?\{([^}]+)\}/g;
const TS_PROPERTY_REGEX = /(\w+)\s*(\?)?:\s*(\w+(?:\[\])?(?:\s*\|\s*\w+)*)/g;
// JSDoc comment extraction
const JSDOC_REGEX = /\/\*\*\s*([\s\S]*?)\s*\*\//g;
const JSDOC_TAG_REGEX = /@(\w+)\s+(.+)/g;
// req.body / req.query / req.params usage
const REQ_BODY_REGEX = /(?:req|request)\.body\s*(?:as\s+(\w+))?/g;
const REQ_QUERY_REGEX = /(?:req|request)\.query\.(\w+)/g;
const REQ_PARAMS_REGEX = /(?:req|request)\.params\.(\w+)/g;
const RES_STATUS_REGEX = /(?:res|response|reply)\.status\((\d+)\)/g;
const RES_JSON_REGEX = /(?:res|response|reply)\.(?:json|send)\s*\(\s*(\{[^}]*\})/g;
// Type annotation on handler: (req: Request<Params, ResBody, ReqBody, Query>)
const EXPRESS_TYPE_PARAMS_REGEX = /Request\s*<\s*(\w+)?\s*,\s*(\w+)?\s*,\s*(\w+)?\s*(?:,\s*(\w+))?\s*>/;
function detectFramework(content) {
    const hasExpress = /require\s*\(\s*['"]express['"]\s*\)|from\s+['"]express['"]/.test(content);
    const hasFastify = /require\s*\(\s*['"]fastify['"]\s*\)|from\s+['"]fastify['"]/.test(content);
    const hasKoa = /require\s*\(\s*['"]@?koa[/-]?router['"]\s*\)|from\s+['"]@?koa[/-]?router['"]/.test(content);
    if (hasFastify)
        return 'fastify';
    if (hasKoa)
        return 'koa';
    if (hasExpress)
        return 'express';
    // Fallback: detect by usage patterns
    if (/(?:router|app)\s*\.\s*(?:get|post|put|delete)\s*\(/.test(content))
        return 'express';
    return 'unknown';
}
function extractTypeInterfaces(content) {
    const interfaces = new Map();
    let match;
    const regex = new RegExp(TS_INTERFACE_REGEX.source, TS_INTERFACE_REGEX.flags);
    while ((match = regex.exec(content)) !== null) {
        const name = match[1];
        const body = match[2];
        const properties = {};
        const propRegex = new RegExp(TS_PROPERTY_REGEX.source, TS_PROPERTY_REGEX.flags);
        let propMatch;
        while ((propMatch = propRegex.exec(body)) !== null) {
            const propName = propMatch[1];
            const optional = propMatch[2] === '?';
            const propType = propMatch[3];
            properties[propName] = {
                type: tsTypeToOpenApi(propType),
                required: !optional,
            };
        }
        interfaces.set(name, { type: 'object', properties });
    }
    return interfaces;
}
function tsTypeToOpenApi(tsType) {
    const clean = tsType.trim().replace(/\[\]$/, '');
    const isArray = tsType.trim().endsWith('[]');
    const map = {
        string: 'string',
        number: 'number',
        boolean: 'boolean',
        Date: 'string',
        any: 'object',
        void: 'null',
        undefined: 'null',
        null: 'null',
        object: 'object',
        bigint: 'integer',
    };
    const openApiType = map[clean] || 'string';
    return isArray ? `array:${openApiType}` : openApiType;
}
function extractJsDocForLine(content, lineNumber) {
    const lines = content.split('\n');
    let commentEnd = lineNumber - 2; // 0-indexed, line before route
    if (commentEnd < 0)
        return { tags: [] };
    // Walk backwards to find JSDoc end
    while (commentEnd >= 0 && lines[commentEnd].trim() === '')
        commentEnd--;
    if (commentEnd < 0 || !lines[commentEnd].trim().endsWith('*/'))
        return { tags: [] };
    // Find JSDoc start
    let commentStart = commentEnd;
    while (commentStart >= 0 && !lines[commentStart].includes('/**'))
        commentStart--;
    if (commentStart < 0)
        return { tags: [] };
    const commentBlock = lines.slice(commentStart, commentEnd + 1).join('\n');
    const cleaned = commentBlock.replace(/\/\*\*|\*\/|\*/g, '').trim();
    const tags = [];
    const tagRegex = new RegExp(JSDOC_TAG_REGEX.source, JSDOC_TAG_REGEX.flags);
    let tagMatch;
    while ((tagMatch = tagRegex.exec(commentBlock)) !== null) {
        if (tagMatch[1] === 'tag' || tagMatch[1] === 'tags') {
            tags.push(...tagMatch[2].split(',').map(t => t.trim()));
        }
    }
    // First line of comment (before any @tags) is description
    const descLines = cleaned.split('\n').filter(l => !l.trim().startsWith('@'));
    const description = descLines.map(l => l.trim()).filter(Boolean).join(' ') || undefined;
    return { description, tags };
}
function extractMiddleware(argsStr) {
    if (!argsStr)
        return [];
    // With the updated regex, argsStr contains only middleware names (comma-separated)
    // The handler (arrow function) is outside the capture group
    const parts = argsStr.split(',').map(s => s.trim()).filter(Boolean);
    return parts.map(m => m.replace(/\s+/g, ''));
}
function extractHandlerName(argsStr) {
    // With the updated regex, the handler is an arrow function outside the capture group
    // argsStr only contains named middleware references
    if (!argsStr)
        return 'anonymous';
    const parts = argsStr.split(',').map(s => s.trim()).filter(Boolean);
    // If there's only one identifier and no arrow/function, it could be a named handler
    if (parts.length === 1 && !parts[0].includes('=>') && !parts[0].includes('function')) {
        return parts[0].replace(/[^a-zA-Z0-9_]/g, '') || 'anonymous';
    }
    return 'anonymous';
}
function inferRequestInfo(content, routeLineStart, interfaces) {
    const lines = content.split('\n');
    // Look at the next 50 lines after route definition for body/query/params usage
    const block = lines.slice(routeLineStart - 1, routeLineStart + 50).join('\n');
    let requestBody;
    let queryParams = [];
    let pathParams = [];
    // Check for typed Request<Params, ResBody, ReqBody, Query>
    const typeMatch = EXPRESS_TYPE_PARAMS_REGEX.exec(block);
    if (typeMatch) {
        const [, paramsType, , reqBodyType, queryType] = typeMatch;
        if (reqBodyType && reqBodyType !== 'any' && interfaces.has(reqBodyType)) {
            requestBody = interfaces.get(reqBodyType);
        }
        if (queryType && queryType !== 'any' && interfaces.has(queryType)) {
            const qi = interfaces.get(queryType);
            if (qi.properties) {
                queryParams = Object.entries(qi.properties).map(([name, info]) => ({
                    name,
                    type: info.type,
                    required: info.required || false,
                }));
            }
        }
        if (paramsType && paramsType !== 'any' && interfaces.has(paramsType)) {
            const pi = interfaces.get(paramsType);
            if (pi.properties) {
                pathParams = Object.entries(pi.properties).map(([name, info]) => ({
                    name,
                    type: info.type,
                    required: true,
                }));
            }
        }
    }
    // Fallback: scan for req.body usage
    if (!requestBody) {
        const bodyRegex = new RegExp(REQ_BODY_REGEX.source, REQ_BODY_REGEX.flags);
        const bodyMatch = bodyRegex.exec(block);
        if (bodyMatch) {
            if (bodyMatch[1] && interfaces.has(bodyMatch[1])) {
                requestBody = interfaces.get(bodyMatch[1]);
            }
            else {
                requestBody = { type: 'object' };
            }
        }
    }
    // Scan for req.query.xxx
    if (queryParams.length === 0) {
        const queryRegex = new RegExp(REQ_QUERY_REGEX.source, REQ_QUERY_REGEX.flags);
        let qm;
        const seen = new Set();
        while ((qm = queryRegex.exec(block)) !== null) {
            if (!seen.has(qm[1])) {
                seen.add(qm[1]);
                queryParams.push({ name: qm[1], type: 'string', required: false });
            }
        }
    }
    // Scan for req.params.xxx
    if (pathParams.length === 0) {
        const paramsRegex = new RegExp(REQ_PARAMS_REGEX.source, REQ_PARAMS_REGEX.flags);
        let pm;
        const seen = new Set();
        while ((pm = paramsRegex.exec(block)) !== null) {
            if (!seen.has(pm[1])) {
                seen.add(pm[1]);
                pathParams.push({ name: pm[1], type: 'string', required: true });
            }
        }
    }
    return { requestBody, queryParams, pathParams };
}
function extractPathParams(routePath) {
    const params = [];
    const regex = /:(\w+)/g;
    let match;
    while ((match = regex.exec(routePath)) !== null) {
        params.push({ name: match[1], type: 'string', required: true });
    }
    return params;
}
function scanExpressRoutes(content, filePath, interfaces) {
    const routes = [];
    const lines = content.split('\n');
    // Standard routes: router.get('/path', ...args)
    const regex = new RegExp(EXPRESS_ROUTE_REGEX.source, EXPRESS_ROUTE_REGEX.flags);
    let match;
    while ((match = regex.exec(content)) !== null) {
        const method = match[1].toUpperCase();
        const routePath = match[2];
        const args = match[3] || '';
        const lineNumber = content.substring(0, match.index).split('\n').length;
        const jsdoc = extractJsDocForLine(content, lineNumber);
        const inferred = inferRequestInfo(content, lineNumber, interfaces);
        // Use URL pattern as the definitive source for path params
        const urlParams = extractPathParams(routePath);
        routes.push({
            method: method === 'ALL' ? 'GET' : method,
            path: routePath,
            handler: extractHandlerName(args),
            middleware: extractMiddleware(args),
            file: filePath,
            line: lineNumber,
            requestBody: inferred.requestBody,
            responseBody: undefined,
            queryParams: inferred.queryParams,
            pathParams: urlParams,
            description: jsdoc.description,
            tags: jsdoc.tags.length > 0 ? jsdoc.tags : [inferTagFromFile(filePath)],
        });
    }
    // Route chaining: router.route('/path').get(h).post(h)
    const chainRegex = new RegExp(EXPRESS_ROUTE_CHAIN_REGEX.source, EXPRESS_ROUTE_CHAIN_REGEX.flags);
    while ((match = chainRegex.exec(content)) !== null) {
        const routePath = match[1];
        const chainBlock = match[2];
        const lineNumber = content.substring(0, match.index).split('\n').length;
        const methodRegex = new RegExp(CHAIN_METHOD_REGEX.source, CHAIN_METHOD_REGEX.flags);
        let methodMatch;
        while ((methodMatch = methodRegex.exec(chainBlock)) !== null) {
            const method = methodMatch[1].toUpperCase();
            const args = methodMatch[2] || '';
            const urlParams = extractPathParams(routePath);
            routes.push({
                method,
                path: routePath,
                handler: extractHandlerName(args),
                middleware: [],
                file: filePath,
                line: lineNumber,
                pathParams: urlParams,
                tags: [inferTagFromFile(filePath)],
            });
        }
    }
    return routes;
}
function scanFastifyRoutes(content, filePath, interfaces) {
    const routes = [];
    // Shorthand: fastify.get('/path', opts, handler)
    const regex = new RegExp(FASTIFY_ROUTE_REGEX.source, FASTIFY_ROUTE_REGEX.flags);
    let match;
    while ((match = regex.exec(content)) !== null) {
        const method = match[1].toUpperCase();
        const routePath = match[2];
        const args = match[3] || '';
        const lineNumber = content.substring(0, match.index).split('\n').length;
        const jsdoc = extractJsDocForLine(content, lineNumber);
        const inferred = inferRequestInfo(content, lineNumber, interfaces);
        const urlParams = extractPathParams(routePath);
        routes.push({
            method,
            path: routePath,
            handler: extractHandlerName(args),
            middleware: [],
            file: filePath,
            line: lineNumber,
            requestBody: inferred.requestBody,
            queryParams: inferred.queryParams,
            pathParams: urlParams.length > 0 ? urlParams : inferred.pathParams,
            description: jsdoc.description,
            tags: jsdoc.tags.length > 0 ? jsdoc.tags : [inferTagFromFile(filePath)],
        });
    }
    // fastify.route({ method: 'GET', url: '/path', ... })
    const objRegex = new RegExp(FASTIFY_ROUTE_OBJ_REGEX.source, FASTIFY_ROUTE_OBJ_REGEX.flags);
    while ((match = objRegex.exec(content)) !== null) {
        const method = match[1].toUpperCase();
        const routePath = match[2];
        const lineNumber = content.substring(0, match.index).split('\n').length;
        const urlParams = extractPathParams(routePath);
        routes.push({
            method,
            path: routePath,
            handler: 'anonymous',
            middleware: [],
            file: filePath,
            line: lineNumber,
            pathParams: urlParams,
            tags: [inferTagFromFile(filePath)],
        });
    }
    return routes;
}
function scanKoaRoutes(content, filePath, interfaces) {
    const routes = [];
    const regex = new RegExp(KOA_ROUTE_REGEX.source, KOA_ROUTE_REGEX.flags);
    let match;
    while ((match = regex.exec(content)) !== null) {
        const method = match[1].toUpperCase();
        const routePath = match[2];
        const args = match[3] || '';
        const lineNumber = content.substring(0, match.index).split('\n').length;
        const jsdoc = extractJsDocForLine(content, lineNumber);
        const urlParams = extractPathParams(routePath);
        routes.push({
            method: method === 'ALL' ? 'GET' : method,
            path: routePath,
            handler: extractHandlerName(args),
            middleware: extractMiddleware(args),
            file: filePath,
            line: lineNumber,
            pathParams: urlParams,
            description: jsdoc.description,
            tags: jsdoc.tags.length > 0 ? jsdoc.tags : [inferTagFromFile(filePath)],
        });
    }
    // Detect router.prefix
    const prefixMatch = /router\s*\.\s*prefix\s*\(\s*['"`]([^'"`]+)['"`]\s*\)/.exec(content);
    if (prefixMatch) {
        const prefix = prefixMatch[1];
        for (const route of routes) {
            if (!route.path.startsWith(prefix)) {
                route.path = prefix + route.path;
            }
        }
    }
    return routes;
}
function inferTagFromFile(filePath) {
    const basename = path.basename(filePath, path.extname(filePath));
    // Remove common suffixes
    const cleaned = basename
        .replace(/[._-]?(routes?|controller|handler|api|router)$/i, '')
        .replace(/[._-]/g, ' ')
        .trim();
    return cleaned || 'default';
}
// Detect prefix from router mount: app.use('/api/v1', router)
function detectRouterPrefix(content) {
    const match = /app\s*\.\s*use\s*\(\s*['"`]([^'"`]+)['"`]\s*,\s*\w+/.exec(content);
    return match ? match[1] : '';
}
async function scanDirectory(dirPath) {
    const resolvedPath = path.resolve(dirPath);
    if (!fs.existsSync(resolvedPath)) {
        throw new Error(`Directory not found: ${resolvedPath}`);
    }
    const stat = fs.statSync(resolvedPath);
    const files = stat.isFile()
        ? [resolvedPath]
        : await (0, glob_1.glob)('**/*.{ts,js,mjs,cjs}', {
            cwd: resolvedPath,
            absolute: true,
            ignore: ['**/node_modules/**', '**/dist/**', '**/build/**', '**/*.d.ts', '**/*.test.*', '**/*.spec.*'],
        });
    const allRoutes = [];
    let detectedFramework = 'unknown';
    for (const file of files) {
        const content = fs.readFileSync(file, 'utf-8');
        const framework = detectFramework(content);
        if (framework !== 'unknown')
            detectedFramework = framework;
        const interfaces = extractTypeInterfaces(content);
        const prefix = detectRouterPrefix(content);
        let routes = [];
        switch (framework) {
            case 'express':
                routes = scanExpressRoutes(content, file, interfaces);
                break;
            case 'fastify':
                routes = scanFastifyRoutes(content, file, interfaces);
                break;
            case 'koa':
                routes = scanKoaRoutes(content, file, interfaces);
                break;
            default:
                // Try all parsers
                routes = [
                    ...scanExpressRoutes(content, file, interfaces),
                    ...scanFastifyRoutes(content, file, interfaces),
                    ...scanKoaRoutes(content, file, interfaces),
                ];
        }
        // Apply prefix
        if (prefix) {
            for (const route of routes) {
                if (!route.path.startsWith(prefix)) {
                    route.path = prefix + route.path;
                }
            }
        }
        allRoutes.push(...routes);
    }
    // Deduplicate routes (same method + path)
    const seen = new Set();
    const uniqueRoutes = allRoutes.filter(r => {
        const key = `${r.method}:${r.path}`;
        if (seen.has(key))
            return false;
        seen.add(key);
        return true;
    });
    return { routes: uniqueRoutes, framework: detectedFramework };
}
//# sourceMappingURL=scanner.js.map