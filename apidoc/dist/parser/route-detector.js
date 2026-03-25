"use strict";
/**
 * Auto-detect Express, Fastify, and Koa route patterns from source code.
 * Supplements JSDoc-based detection when @route tags are missing.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.detectRoutes = detectRoutes;
const METHOD_MAP = {
    get: 'GET',
    post: 'POST',
    put: 'PUT',
    patch: 'PATCH',
    delete: 'DELETE',
    head: 'HEAD',
    options: 'OPTIONS',
};
/**
 * Detect Express-style routes: app.get('/path', handler) or router.get('/path', handler)
 */
function detectExpressRoutes(source) {
    const routes = [];
    const regex = /(?:app|router|route)\.(get|post|put|patch|delete|head|options)\s*\(\s*['"`]([^'"`]+)['"`]/gi;
    let match;
    while ((match = regex.exec(source)) !== null) {
        const beforeMatch = source.substring(0, match.index);
        const line = beforeMatch.split('\n').length;
        const method = METHOD_MAP[match[1].toLowerCase()];
        if (method) {
            routes.push({
                method,
                path: match[2],
                line,
                framework: 'express',
            });
        }
    }
    return routes;
}
/**
 * Detect Fastify-style routes: fastify.get('/path', handler) or { method: 'GET', url: '/path' }
 */
function detectFastifyRoutes(source) {
    const routes = [];
    // fastify.get('/path', ...)
    const methodRegex = /fastify\.(get|post|put|patch|delete|head|options)\s*\(\s*['"`]([^'"`]+)['"`]/gi;
    let match;
    while ((match = methodRegex.exec(source)) !== null) {
        const beforeMatch = source.substring(0, match.index);
        const line = beforeMatch.split('\n').length;
        const method = METHOD_MAP[match[1].toLowerCase()];
        if (method) {
            routes.push({ method, path: match[2], line, framework: 'fastify' });
        }
    }
    // fastify.route({ method: 'GET', url: '/path' })
    const routeRegex = /\.route\s*\(\s*\{[^}]*method\s*:\s*['"`](GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)['"`][^}]*url\s*:\s*['"`]([^'"`]+)['"`]/gi;
    while ((match = routeRegex.exec(source)) !== null) {
        const beforeMatch = source.substring(0, match.index);
        const line = beforeMatch.split('\n').length;
        routes.push({
            method: match[1].toUpperCase(),
            path: match[2],
            line,
            framework: 'fastify',
        });
    }
    return routes;
}
/**
 * Detect Koa-style routes: router.get('/path', handler)
 */
function detectKoaRoutes(source) {
    const routes = [];
    const regex = /router\.(get|post|put|patch|delete|head|options)\s*\(\s*['"`]([^'"`]+)['"`]/gi;
    let match;
    while ((match = regex.exec(source)) !== null) {
        const beforeMatch = source.substring(0, match.index);
        const line = beforeMatch.split('\n').length;
        const method = METHOD_MAP[match[1].toLowerCase()];
        if (method) {
            routes.push({ method, path: match[2], line, framework: 'koa' });
        }
    }
    return routes;
}
/**
 * Auto-detect all routes from source code across frameworks.
 */
function detectRoutes(source) {
    const all = [
        ...detectExpressRoutes(source),
        ...detectFastifyRoutes(source),
        ...detectKoaRoutes(source),
    ];
    // Deduplicate by method + path + line
    const seen = new Set();
    return all.filter((r) => {
        const key = `${r.method}:${r.path}:${r.line}`;
        if (seen.has(key))
            return false;
        seen.add(key);
        return true;
    });
}
//# sourceMappingURL=route-detector.js.map