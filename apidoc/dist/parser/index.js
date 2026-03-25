"use strict";
/**
 * Main parser module: scan files, extract comments, detect routes, produce ApiDoc.
 */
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
exports.scanDirectory = scanDirectory;
exports.parseFile = parseFile;
exports.buildApiDoc = buildApiDoc;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const glob_1 = require("glob");
const comment_parser_1 = require("./comment-parser");
const route_detector_1 = require("./route-detector");
const SUPPORTED_EXTENSIONS = ['.js', '.ts', '.jsx', '.tsx', '.mjs', '.cjs'];
/**
 * Recursively scan a directory for source files and parse API endpoints.
 */
async function scanDirectory(dirPath) {
    const resolvedPath = path.resolve(dirPath);
    const stat = fs.statSync(resolvedPath);
    let files;
    if (stat.isFile()) {
        files = [resolvedPath];
    }
    else {
        const pattern = path.join(resolvedPath, '**', '*').replace(/\\/g, '/');
        files = await (0, glob_1.glob)(pattern, { nodir: true });
        files = files.filter((f) => SUPPORTED_EXTENSIONS.includes(path.extname(f)));
    }
    const endpoints = [];
    for (const file of files) {
        const source = fs.readFileSync(file, 'utf-8');
        const fileEndpoints = parseFile(source, file);
        endpoints.push(...fileEndpoints);
    }
    return endpoints;
}
/**
 * Parse a single file for API endpoints.
 */
function parseFile(source, filePath) {
    const endpoints = [];
    // 1. Extract from JSDoc comments with @route tags
    const blocks = (0, comment_parser_1.extractCommentBlocks)(source, filePath);
    for (const block of blocks) {
        const endpoint = (0, comment_parser_1.parseCommentBlock)(block);
        if (endpoint) {
            endpoints.push(endpoint);
        }
    }
    // 2. Auto-detect routes from framework patterns (only add if not already documented)
    const detectedRoutes = (0, route_detector_1.detectRoutes)(source);
    for (const route of detectedRoutes) {
        const alreadyDocumented = endpoints.some((ep) => ep.method === route.method && ep.path === route.path);
        if (!alreadyDocumented) {
            // Check if there's a JSDoc comment right before this route
            const nearbyBlock = blocks.find((b) => {
                const diff = route.line - b.line;
                return diff >= 0 && diff <= 3; // comment is within 3 lines before the route
            });
            let summary = '';
            let description = '';
            if (nearbyBlock) {
                const lines = nearbyBlock.text
                    .split('\n')
                    .map((l) => l.replace(/^\s*\*\s?/, '').trim())
                    .filter((l) => l.length > 0 && !l.startsWith('@'));
                summary = lines[0] || '';
                description = lines.join('\n');
            }
            endpoints.push({
                method: route.method,
                path: route.path,
                summary: summary || `${route.method} ${route.path}`,
                description,
                tag: inferTagFromPath(route.path),
                params: [],
                responses: [],
                deprecated: false,
                auth: null,
                file: filePath,
                line: route.line,
            });
        }
    }
    return endpoints;
}
/**
 * Infer a tag/group name from a route path.
 * e.g., /api/users/:id -> Users
 */
function inferTagFromPath(routePath) {
    const parts = routePath.split('/').filter(Boolean);
    // Skip 'api', 'v1', etc.
    for (const part of parts) {
        if (/^(api|v\d+)$/i.test(part))
            continue;
        if (part.startsWith(':') || part.startsWith('{'))
            continue;
        return part.charAt(0).toUpperCase() + part.slice(1);
    }
    return 'default';
}
/**
 * Group endpoints by tag and produce a full ApiDoc.
 */
function buildApiDoc(endpoints, options) {
    const groupMap = new Map();
    for (const ep of endpoints) {
        const tag = ep.tag || 'default';
        if (!groupMap.has(tag)) {
            groupMap.set(tag, []);
        }
        groupMap.get(tag).push(ep);
    }
    const groups = [];
    for (const [name, eps] of groupMap) {
        // Sort endpoints within group by path, then method
        eps.sort((a, b) => {
            const pathCmp = a.path.localeCompare(b.path);
            if (pathCmp !== 0)
                return pathCmp;
            return a.method.localeCompare(b.method);
        });
        groups.push({
            name,
            description: '',
            endpoints: eps,
        });
    }
    // Sort groups alphabetically, but keep 'default' last
    groups.sort((a, b) => {
        if (a.name === 'default')
            return 1;
        if (b.name === 'default')
            return -1;
        return a.name.localeCompare(b.name);
    });
    return {
        title: options.title,
        version: options.version,
        description: options.description,
        baseUrl: options.baseUrl,
        groups,
    };
}
//# sourceMappingURL=index.js.map