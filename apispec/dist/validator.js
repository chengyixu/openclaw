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
exports.validateSpec = validateSpec;
exports.loadSpec = loadSpec;
const fs = __importStar(require("fs"));
const yaml = __importStar(require("js-yaml"));
const path = __importStar(require("path"));
function loadSpec(filePath) {
    const content = fs.readFileSync(filePath, 'utf-8');
    const ext = path.extname(filePath).toLowerCase();
    if (ext === '.json') {
        return JSON.parse(content);
    }
    return yaml.load(content);
}
function validateOpenAPIVersion(spec, errors) {
    if (!spec.openapi) {
        errors.push({
            path: '/openapi',
            message: 'Missing required field "openapi". Must be a valid OpenAPI version string (e.g., "3.0.3").',
            severity: 'error',
        });
    }
    else if (!/^3\.\d+\.\d+$/.test(spec.openapi)) {
        errors.push({
            path: '/openapi',
            message: `Invalid OpenAPI version "${spec.openapi}". Must match pattern 3.x.x.`,
            severity: 'error',
        });
    }
}
function validateInfo(spec, errors) {
    if (!spec.info) {
        errors.push({
            path: '/info',
            message: 'Missing required field "info".',
            severity: 'error',
        });
        return;
    }
    if (!spec.info.title) {
        errors.push({
            path: '/info/title',
            message: 'Missing required field "info.title".',
            severity: 'error',
        });
    }
    if (!spec.info.version) {
        errors.push({
            path: '/info/version',
            message: 'Missing required field "info.version".',
            severity: 'error',
        });
    }
    if (!spec.info.description) {
        errors.push({
            path: '/info/description',
            message: 'Missing recommended field "info.description".',
            severity: 'warning',
        });
    }
    if (!spec.info.contact) {
        errors.push({
            path: '/info/contact',
            message: 'Consider adding "info.contact" with maintainer details.',
            severity: 'info',
        });
    }
}
function validatePaths(spec, errors) {
    if (!spec.paths) {
        errors.push({
            path: '/paths',
            message: 'Missing required field "paths".',
            severity: 'error',
        });
        return;
    }
    if (typeof spec.paths !== 'object' || Array.isArray(spec.paths)) {
        errors.push({
            path: '/paths',
            message: '"paths" must be an object.',
            severity: 'error',
        });
        return;
    }
    const validMethods = ['get', 'post', 'put', 'patch', 'delete', 'options', 'head', 'trace'];
    for (const [pathStr, pathItem] of Object.entries(spec.paths)) {
        // Validate path format
        if (!pathStr.startsWith('/')) {
            errors.push({
                path: `/paths/${pathStr}`,
                message: `Path "${pathStr}" must start with "/".`,
                severity: 'error',
            });
        }
        // Check for path parameter consistency
        const pathParams = (pathStr.match(/\{(\w+)\}/g) || []).map(p => p.slice(1, -1));
        if (typeof pathItem !== 'object' || pathItem === null) {
            errors.push({
                path: `/paths/${pathStr}`,
                message: `Path item must be an object.`,
                severity: 'error',
            });
            continue;
        }
        for (const [method, operation] of Object.entries(pathItem)) {
            if (method === 'parameters' || method === 'summary' || method === 'description')
                continue;
            if (!validMethods.includes(method)) {
                errors.push({
                    path: `/paths/${pathStr}/${method}`,
                    message: `Invalid HTTP method "${method}". Must be one of: ${validMethods.join(', ')}.`,
                    severity: 'error',
                });
                continue;
            }
            validateOperation(pathStr, method, operation, pathParams, errors);
        }
    }
}
function validateOperation(pathStr, method, operation, pathParams, errors) {
    const opPath = `/paths/${pathStr}/${method}`;
    if (!operation || typeof operation !== 'object') {
        errors.push({
            path: opPath,
            message: 'Operation must be an object.',
            severity: 'error',
        });
        return;
    }
    // Responses are required
    if (!operation.responses || Object.keys(operation.responses).length === 0) {
        errors.push({
            path: `${opPath}/responses`,
            message: 'Operation must have at least one response defined.',
            severity: 'error',
        });
    }
    else {
        // Validate response codes
        for (const code of Object.keys(operation.responses)) {
            if (!/^\d{3}$/.test(code) && code !== 'default') {
                errors.push({
                    path: `${opPath}/responses/${code}`,
                    message: `Invalid response code "${code}". Must be a 3-digit HTTP status code or "default".`,
                    severity: 'error',
                });
            }
        }
    }
    // Check path parameters are declared
    if (pathParams.length > 0) {
        const declaredParams = (operation.parameters || [])
            .filter((p) => p.in === 'path')
            .map((p) => p.name);
        for (const param of pathParams) {
            if (!declaredParams.includes(param)) {
                errors.push({
                    path: `${opPath}/parameters`,
                    message: `Path parameter "{${param}}" in path "${pathStr}" is not declared in parameters.`,
                    severity: 'warning',
                });
            }
        }
    }
    // Check operationId
    if (!operation.operationId) {
        errors.push({
            path: `${opPath}/operationId`,
            message: `Missing "operationId" for ${method.toUpperCase()} ${pathStr}.`,
            severity: 'warning',
        });
    }
    // Check tags
    if (!operation.tags || operation.tags.length === 0) {
        errors.push({
            path: `${opPath}/tags`,
            message: `No tags defined for ${method.toUpperCase()} ${pathStr}. Consider adding tags for organization.`,
            severity: 'info',
        });
    }
    // Check request body for methods that typically need one
    if (['post', 'put', 'patch'].includes(method) && !operation.requestBody) {
        errors.push({
            path: `${opPath}/requestBody`,
            message: `${method.toUpperCase()} ${pathStr} has no requestBody defined. Consider adding one.`,
            severity: 'info',
        });
    }
    // Check description
    if (!operation.summary && !operation.description) {
        errors.push({
            path: `${opPath}/description`,
            message: `No summary or description for ${method.toUpperCase()} ${pathStr}.`,
            severity: 'info',
        });
    }
}
function validateComponents(spec, errors) {
    if (!spec.components)
        return;
    // Validate schemas
    if (spec.components.schemas) {
        for (const [name, schema] of Object.entries(spec.components.schemas)) {
            if (typeof schema !== 'object' || schema === null) {
                errors.push({
                    path: `/components/schemas/${name}`,
                    message: `Schema "${name}" must be an object.`,
                    severity: 'error',
                });
            }
        }
    }
    // Validate security schemes
    if (spec.components.securitySchemes) {
        for (const [name, scheme] of Object.entries(spec.components.securitySchemes)) {
            const s = scheme;
            if (!s.type) {
                errors.push({
                    path: `/components/securitySchemes/${name}`,
                    message: `Security scheme "${name}" is missing required "type" field.`,
                    severity: 'error',
                });
            }
        }
    }
}
function validateRefs(spec, errors) {
    const specStr = JSON.stringify(spec);
    const refMatches = specStr.match(/"\$ref"\s*:\s*"([^"]+)"/g);
    if (!refMatches)
        return;
    for (const refMatch of refMatches) {
        const refValue = refMatch.match(/"([^"]+)"$/)?.[1];
        if (!refValue)
            continue;
        // Only validate internal refs
        if (refValue.startsWith('#/')) {
            const parts = refValue.slice(2).split('/');
            let current = spec;
            let valid = true;
            for (const part of parts) {
                if (current && typeof current === 'object' && part in current) {
                    current = current[part];
                }
                else {
                    valid = false;
                    break;
                }
            }
            if (!valid) {
                errors.push({
                    path: refValue,
                    message: `Broken $ref: "${refValue}" does not resolve to a valid definition.`,
                    severity: 'error',
                });
            }
        }
    }
}
function validateSpec(filePath) {
    const allIssues = [];
    let spec;
    try {
        spec = loadSpec(filePath);
    }
    catch (e) {
        return {
            valid: false,
            errors: [{
                    path: '/',
                    message: `Failed to parse spec file: ${e.message}`,
                    severity: 'error',
                }],
            warnings: [],
            info: [],
            summary: 'Failed to parse specification file.',
        };
    }
    if (!spec || typeof spec !== 'object') {
        return {
            valid: false,
            errors: [{
                    path: '/',
                    message: 'Spec file is empty or not a valid object.',
                    severity: 'error',
                }],
            warnings: [],
            info: [],
            summary: 'Invalid specification file.',
        };
    }
    validateOpenAPIVersion(spec, allIssues);
    validateInfo(spec, allIssues);
    validatePaths(spec, allIssues);
    validateComponents(spec, allIssues);
    validateRefs(spec, allIssues);
    const errors = allIssues.filter(e => e.severity === 'error');
    const warnings = allIssues.filter(e => e.severity === 'warning');
    const info = allIssues.filter(e => e.severity === 'info');
    const valid = errors.length === 0;
    const pathCount = spec.paths ? Object.keys(spec.paths).length : 0;
    const operationCount = spec.paths
        ? Object.values(spec.paths).reduce((acc, p) => {
            return acc + Object.keys(p).filter(k => ['get', 'post', 'put', 'patch', 'delete', 'options', 'head', 'trace'].includes(k)).length;
        }, 0)
        : 0;
    const summary = valid
        ? `Valid OpenAPI spec: ${pathCount} paths, ${operationCount} operations. ${warnings.length} warning(s), ${info.length} suggestion(s).`
        : `Invalid OpenAPI spec: ${errors.length} error(s), ${warnings.length} warning(s). Fix errors to produce a valid spec.`;
    return { valid, errors, warnings, info, summary };
}
//# sourceMappingURL=validator.js.map