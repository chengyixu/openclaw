"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseUrl = parseUrl;
exports.matchRoute = matchRoute;
exports.matchCustomRoute = matchCustomRoute;
exports.handleRequest = handleRequest;
const logger_1 = require("./logger");
function parseUrl(url) {
    const [pathname, queryString] = (url || '/').split('?');
    const queryParams = {};
    if (queryString) {
        for (const pair of queryString.split('&')) {
            const [key, value] = pair.split('=');
            if (key) {
                queryParams[decodeURIComponent(key)] = decodeURIComponent(value || '');
            }
        }
    }
    return { pathname: pathname || '/', queryParams };
}
function matchRoute(pathname, resources) {
    // Remove leading/trailing slashes
    const segments = pathname.replace(/^\/|\/$/g, '').split('/');
    if (segments.length === 0 || segments[0] === '')
        return null;
    const resource = segments[0];
    if (!resources.includes(resource))
        return null;
    const id = segments.length >= 2 ? segments[1] : undefined;
    return { resource, id, queryParams: {} };
}
function matchCustomRoute(method, pathname, customRoutes) {
    for (const route of customRoutes) {
        if (route.method.toUpperCase() === method.toUpperCase() && route.path === pathname) {
            return route;
        }
    }
    return null;
}
function readBody(req) {
    return new Promise((resolve, reject) => {
        let body = '';
        req.on('data', (chunk) => (body += chunk));
        req.on('end', () => resolve(body));
        req.on('error', reject);
    });
}
function sendJson(res, statusCode, data) {
    const body = JSON.stringify(data, null, 2);
    res.writeHead(statusCode, {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With',
    });
    res.end(body);
}
function sendCorsHeaders(res) {
    res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With',
        'Access-Control-Max-Age': '86400',
    });
    res.end();
}
async function handleRequest(req, res, store, customRoutes, delay) {
    const startTime = Date.now();
    const method = (req.method || 'GET').toUpperCase();
    const rawUrl = req.url || '/';
    const { pathname, queryParams } = parseUrl(rawUrl);
    // Apply delay
    if (delay > 0) {
        await new Promise((resolve) => setTimeout(resolve, delay));
    }
    // Handle CORS preflight
    if (method === 'OPTIONS') {
        sendCorsHeaders(res);
        (0, logger_1.logRequest)(method, rawUrl, 204, Date.now() - startTime);
        return;
    }
    // Check custom routes first
    const customMatch = matchCustomRoute(method, pathname, customRoutes);
    if (customMatch) {
        const status = customMatch.status || 200;
        if (customMatch.headers) {
            for (const [key, value] of Object.entries(customMatch.headers)) {
                res.setHeader(key, value);
            }
        }
        sendJson(res, status, customMatch.body || {});
        (0, logger_1.logRequest)(method, rawUrl, status, Date.now() - startTime);
        return;
    }
    // Root endpoint — list resources
    if (pathname === '/') {
        const resources = {};
        for (const r of store.getResources()) {
            resources[r] = `/${r}`;
        }
        sendJson(res, 200, resources);
        (0, logger_1.logRequest)(method, rawUrl, 200, Date.now() - startTime);
        return;
    }
    // Match resource routes
    const routeMatch = matchRoute(pathname, store.getResources());
    if (!routeMatch) {
        sendJson(res, 404, { error: 'Not found' });
        (0, logger_1.logRequest)(method, rawUrl, 404, Date.now() - startTime);
        return;
    }
    const { resource, id } = routeMatch;
    try {
        switch (method) {
            case 'GET': {
                if (id) {
                    const item = store.getById(resource, id);
                    if (!item) {
                        sendJson(res, 404, { error: `${resource} with id ${id} not found` });
                        (0, logger_1.logRequest)(method, rawUrl, 404, Date.now() - startTime);
                        return;
                    }
                    sendJson(res, 200, item);
                    (0, logger_1.logRequest)(method, rawUrl, 200, Date.now() - startTime);
                }
                else {
                    let items = store.query(resource, queryParams) || [];
                    // Sorting
                    const sortField = queryParams['_sort'];
                    const sortOrder = queryParams['_order'] || 'asc';
                    if (sortField) {
                        items = store.sort(items, sortField, sortOrder);
                    }
                    // Pagination
                    const page = queryParams['_page'] ? parseInt(queryParams['_page'], 10) : undefined;
                    const limit = queryParams['_limit'] ? parseInt(queryParams['_limit'], 10) : undefined;
                    if (page || limit) {
                        const result = store.paginate(items, page, limit);
                        res.setHeader('X-Total-Count', String(result.total));
                        sendJson(res, 200, result.data);
                    }
                    else {
                        sendJson(res, 200, items);
                    }
                    (0, logger_1.logRequest)(method, rawUrl, 200, Date.now() - startTime);
                }
                break;
            }
            case 'POST': {
                if (id) {
                    sendJson(res, 400, { error: 'Cannot POST to a specific ID' });
                    (0, logger_1.logRequest)(method, rawUrl, 400, Date.now() - startTime);
                    return;
                }
                const postBody = await readBody(req);
                let postData;
                try {
                    postData = JSON.parse(postBody);
                }
                catch {
                    sendJson(res, 400, { error: 'Invalid JSON body' });
                    (0, logger_1.logRequest)(method, rawUrl, 400, Date.now() - startTime);
                    return;
                }
                const created = store.create(resource, postData);
                sendJson(res, 201, created);
                (0, logger_1.logRequest)(method, rawUrl, 201, Date.now() - startTime);
                break;
            }
            case 'PUT':
            case 'PATCH': {
                if (!id) {
                    sendJson(res, 400, { error: 'ID required for PUT/PATCH' });
                    (0, logger_1.logRequest)(method, rawUrl, 400, Date.now() - startTime);
                    return;
                }
                const putBody = await readBody(req);
                let putData;
                try {
                    putData = JSON.parse(putBody);
                }
                catch {
                    sendJson(res, 400, { error: 'Invalid JSON body' });
                    (0, logger_1.logRequest)(method, rawUrl, 400, Date.now() - startTime);
                    return;
                }
                const updated = store.update(resource, id, putData);
                if (!updated) {
                    sendJson(res, 404, { error: `${resource} with id ${id} not found` });
                    (0, logger_1.logRequest)(method, rawUrl, 404, Date.now() - startTime);
                    return;
                }
                sendJson(res, 200, updated);
                (0, logger_1.logRequest)(method, rawUrl, 200, Date.now() - startTime);
                break;
            }
            case 'DELETE': {
                if (!id) {
                    sendJson(res, 400, { error: 'ID required for DELETE' });
                    (0, logger_1.logRequest)(method, rawUrl, 400, Date.now() - startTime);
                    return;
                }
                const deleted = store.delete(resource, id);
                if (!deleted) {
                    sendJson(res, 404, { error: `${resource} with id ${id} not found` });
                    (0, logger_1.logRequest)(method, rawUrl, 404, Date.now() - startTime);
                    return;
                }
                sendJson(res, 200, {});
                (0, logger_1.logRequest)(method, rawUrl, 200, Date.now() - startTime);
                break;
            }
            default:
                sendJson(res, 405, { error: `Method ${method} not allowed` });
                (0, logger_1.logRequest)(method, rawUrl, 405, Date.now() - startTime);
        }
    }
    catch (err) {
        sendJson(res, 500, { error: err.message || 'Internal server error' });
        (0, logger_1.logRequest)(method, rawUrl, 500, Date.now() - startTime);
    }
}
