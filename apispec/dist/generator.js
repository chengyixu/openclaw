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
exports.generateSpec = generateSpec;
exports.specToString = specToString;
exports.writeSpec = writeSpec;
exports.generateRouteStubs = generateRouteStubs;
const fs = __importStar(require("fs"));
const yaml = __importStar(require("js-yaml"));
function convertPathParams(routePath) {
    // Convert Express-style :param to OpenAPI {param}
    return routePath.replace(/:(\w+)/g, '{$1}');
}
function schemaToOpenApi(schema) {
    if (schema.ref) {
        return { $ref: `#/components/schemas/${schema.ref}` };
    }
    if (schema.type.startsWith('array:')) {
        const itemType = schema.type.replace('array:', '');
        return {
            type: 'array',
            items: { type: itemType },
        };
    }
    const result = { type: schema.type };
    if (schema.properties) {
        result.properties = {};
        const required = [];
        for (const [name, info] of Object.entries(schema.properties)) {
            let propSchema;
            if (info.type.startsWith('array:')) {
                const itemType = info.type.replace('array:', '');
                propSchema = { type: 'array', items: { type: itemType } };
            }
            else {
                propSchema = { type: info.type };
            }
            if (info.description)
                propSchema.description = info.description;
            result.properties[name] = propSchema;
            if (info.required)
                required.push(name);
        }
        if (required.length > 0)
            result.required = required;
    }
    return result;
}
function paramToOpenApi(param, location) {
    const result = {
        name: param.name,
        in: location,
        required: location === 'path' ? true : param.required,
        schema: { type: param.type.startsWith('array:') ? 'string' : param.type },
    };
    if (param.description)
        result.description = param.description;
    return result;
}
function generateOperationId(method, routePath) {
    const parts = routePath
        .split('/')
        .filter(Boolean)
        .map(p => {
        if (p.startsWith(':') || p.startsWith('{')) {
            const name = p.replace(/[:{}]/g, '');
            return 'By' + name.charAt(0).toUpperCase() + name.slice(1);
        }
        return p.charAt(0).toUpperCase() + p.slice(1);
    });
    const methodPrefix = method.toLowerCase();
    return methodPrefix + parts.join('');
}
function inferSecurityFromMiddleware(middleware) {
    const authMiddleware = middleware.filter(m => /auth|jwt|passport|verify|token|bearer|session|protect/i.test(m));
    if (authMiddleware.length > 0) {
        return [{ bearerAuth: [] }];
    }
    return undefined;
}
function inferResponseFromMethod(method) {
    const responses = {};
    switch (method) {
        case 'GET':
            responses['200'] = {
                description: 'Successful response',
                content: { 'application/json': { schema: { type: 'object' } } },
            };
            responses['404'] = { description: 'Not found' };
            break;
        case 'POST':
            responses['201'] = {
                description: 'Created successfully',
                content: { 'application/json': { schema: { type: 'object' } } },
            };
            responses['400'] = { description: 'Bad request' };
            break;
        case 'PUT':
        case 'PATCH':
            responses['200'] = {
                description: 'Updated successfully',
                content: { 'application/json': { schema: { type: 'object' } } },
            };
            responses['400'] = { description: 'Bad request' };
            responses['404'] = { description: 'Not found' };
            break;
        case 'DELETE':
            responses['204'] = { description: 'Deleted successfully' };
            responses['404'] = { description: 'Not found' };
            break;
        default:
            responses['200'] = {
                description: 'Successful response',
                content: { 'application/json': { schema: { type: 'object' } } },
            };
    }
    responses['500'] = { description: 'Internal server error' };
    return responses;
}
function generateSpec(routes, options = {}) {
    const { title = 'API Documentation', version = '1.0.0', description = 'Auto-generated OpenAPI specification', serverUrl = 'http://localhost:3000', } = options;
    // Collect unique tags
    const tagSet = new Set();
    for (const route of routes) {
        if (route.tags)
            route.tags.forEach(t => tagSet.add(t));
    }
    const spec = {
        openapi: '3.0.3',
        info: { title, version, description },
        servers: [{ url: serverUrl, description: 'Default server' }],
        paths: {},
        components: {
            schemas: {},
            securitySchemes: {},
        },
        tags: Array.from(tagSet).sort().map(name => ({ name })),
    };
    // Check if any route uses auth middleware
    const hasAuth = routes.some(r => r.middleware.some(m => /auth|jwt|passport|verify|token|bearer|session|protect/i.test(m)));
    if (hasAuth) {
        spec.components.securitySchemes = {
            bearerAuth: {
                type: 'http',
                scheme: 'bearer',
                bearerFormat: 'JWT',
            },
        };
    }
    // Build paths
    for (const route of routes) {
        const openApiPath = convertPathParams(route.path);
        const method = route.method.toLowerCase();
        if (!spec.paths[openApiPath]) {
            spec.paths[openApiPath] = {};
        }
        const operation = {
            operationId: generateOperationId(route.method, route.path),
            tags: route.tags || ['default'],
            responses: inferResponseFromMethod(route.method),
        };
        if (route.description) {
            operation.summary = route.description;
            operation.description = route.description;
        }
        // Parameters
        const parameters = [];
        // Path params
        if (route.pathParams && route.pathParams.length > 0) {
            for (const param of route.pathParams) {
                parameters.push(paramToOpenApi(param, 'path'));
            }
        }
        // Query params
        if (route.queryParams && route.queryParams.length > 0) {
            for (const param of route.queryParams) {
                parameters.push(paramToOpenApi(param, 'query'));
            }
        }
        if (parameters.length > 0) {
            operation.parameters = parameters;
        }
        // Request body (for POST, PUT, PATCH)
        if (['POST', 'PUT', 'PATCH'].includes(route.method) && route.requestBody) {
            operation.requestBody = {
                required: true,
                content: {
                    'application/json': {
                        schema: schemaToOpenApi(route.requestBody),
                    },
                },
            };
        }
        // Security
        const security = inferSecurityFromMiddleware(route.middleware);
        if (security) {
            operation.security = security;
        }
        spec.paths[openApiPath][method] = operation;
    }
    // Clean up empty components
    if (Object.keys(spec.components.schemas).length === 0 &&
        Object.keys(spec.components.securitySchemes).length === 0) {
        delete spec.components;
    }
    else {
        if (Object.keys(spec.components.schemas).length === 0)
            delete spec.components.schemas;
        if (Object.keys(spec.components.securitySchemes).length === 0)
            delete spec.components.securitySchemes;
    }
    return spec;
}
function specToString(spec, format = 'yaml') {
    if (format === 'json') {
        return JSON.stringify(spec, null, 2);
    }
    return yaml.dump(spec, {
        indent: 2,
        lineWidth: 120,
        noRefs: true,
        sortKeys: false,
    });
}
function writeSpec(spec, outputPath, format) {
    const ext = outputPath.endsWith('.json') ? 'json' : 'yaml';
    const actualFormat = format || ext;
    const content = specToString(spec, actualFormat);
    fs.writeFileSync(outputPath, content, 'utf-8');
}
function generateRouteStubs(spec, framework = 'express') {
    const lines = [];
    switch (framework) {
        case 'express':
            lines.push("import { Router, Request, Response } from 'express';");
            lines.push('');
            lines.push('const router = Router();');
            lines.push('');
            break;
        case 'fastify':
            lines.push("import { FastifyInstance } from 'fastify';");
            lines.push('');
            lines.push('export default async function routes(fastify: FastifyInstance) {');
            break;
        case 'koa':
            lines.push("import Router from '@koa/router';");
            lines.push("import { Context } from 'koa';");
            lines.push('');
            lines.push('const router = new Router();');
            lines.push('');
            break;
    }
    for (const [pathStr, methods] of Object.entries(spec.paths)) {
        for (const [method, operation] of Object.entries(methods)) {
            const op = operation;
            const expressPath = pathStr.replace(/\{(\w+)\}/g, ':$1');
            if (op.summary) {
                lines.push(`  /** ${op.summary} */`);
            }
            switch (framework) {
                case 'express':
                    lines.push(`router.${method}('${expressPath}', async (req: Request, res: Response) => {`);
                    lines.push('  // TODO: Implement');
                    if (method === 'get') {
                        lines.push("  res.json({ message: 'Not implemented' });");
                    }
                    else if (method === 'post') {
                        lines.push("  res.status(201).json({ message: 'Created' });");
                    }
                    else if (method === 'delete') {
                        lines.push('  res.status(204).send();');
                    }
                    else {
                        lines.push("  res.json({ message: 'Updated' });");
                    }
                    lines.push('});');
                    lines.push('');
                    break;
                case 'fastify':
                    lines.push(`  fastify.${method}('${expressPath}', async (request, reply) => {`);
                    lines.push('    // TODO: Implement');
                    if (method === 'post') {
                        lines.push("    return reply.code(201).send({ message: 'Created' });");
                    }
                    else if (method === 'delete') {
                        lines.push('    return reply.code(204).send();');
                    }
                    else {
                        lines.push("    return { message: 'Not implemented' };");
                    }
                    lines.push('  });');
                    lines.push('');
                    break;
                case 'koa':
                    lines.push(`router.${method}('${expressPath}', async (ctx: Context) => {`);
                    lines.push('  // TODO: Implement');
                    if (method === 'post') {
                        lines.push('  ctx.status = 201;');
                        lines.push("  ctx.body = { message: 'Created' };");
                    }
                    else if (method === 'delete') {
                        lines.push('  ctx.status = 204;');
                    }
                    else {
                        lines.push("  ctx.body = { message: 'Not implemented' };");
                    }
                    lines.push('});');
                    lines.push('');
                    break;
            }
        }
    }
    if (framework === 'fastify') {
        lines.push('}');
    }
    else {
        lines.push('export default router;');
    }
    return lines.join('\n');
}
//# sourceMappingURL=generator.js.map