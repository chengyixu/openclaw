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
exports.diffSpecs = diffSpecs;
const fs = __importStar(require("fs"));
const yaml = __importStar(require("js-yaml"));
const path = __importStar(require("path"));
function loadSpec(filePath) {
    const content = fs.readFileSync(filePath, 'utf-8');
    const ext = path.extname(filePath).toLowerCase();
    if (ext === '.json')
        return JSON.parse(content);
    return yaml.load(content);
}
function diffPaths(oldPaths, newPaths) {
    const entries = [];
    const allPaths = new Set([...Object.keys(oldPaths || {}), ...Object.keys(newPaths || {})]);
    const validMethods = ['get', 'post', 'put', 'patch', 'delete', 'options', 'head', 'trace'];
    for (const pathStr of allPaths) {
        const oldPath = oldPaths?.[pathStr];
        const newPath = newPaths?.[pathStr];
        if (!oldPath && newPath) {
            // New path added
            const methods = Object.keys(newPath).filter(m => validMethods.includes(m));
            for (const method of methods) {
                entries.push({
                    type: 'added',
                    path: `${method.toUpperCase()} ${pathStr}`,
                    description: `New endpoint added: ${method.toUpperCase()} ${pathStr}`,
                    breaking: false,
                });
            }
            continue;
        }
        if (oldPath && !newPath) {
            // Path removed
            const methods = Object.keys(oldPath).filter(m => validMethods.includes(m));
            for (const method of methods) {
                entries.push({
                    type: 'removed',
                    path: `${method.toUpperCase()} ${pathStr}`,
                    description: `Endpoint removed: ${method.toUpperCase()} ${pathStr}`,
                    breaking: true,
                });
            }
            continue;
        }
        // Both exist — diff methods
        const allMethods = new Set([
            ...Object.keys(oldPath || {}).filter(m => validMethods.includes(m)),
            ...Object.keys(newPath || {}).filter(m => validMethods.includes(m)),
        ]);
        for (const method of allMethods) {
            const oldOp = oldPath?.[method];
            const newOp = newPath?.[method];
            if (!oldOp && newOp) {
                entries.push({
                    type: 'added',
                    path: `${method.toUpperCase()} ${pathStr}`,
                    description: `New method added: ${method.toUpperCase()} ${pathStr}`,
                    breaking: false,
                });
                continue;
            }
            if (oldOp && !newOp) {
                entries.push({
                    type: 'removed',
                    path: `${method.toUpperCase()} ${pathStr}`,
                    description: `Method removed: ${method.toUpperCase()} ${pathStr}`,
                    breaking: true,
                });
                continue;
            }
            // Both exist — diff operation details
            diffOperation(method, pathStr, oldOp, newOp, entries);
        }
    }
    return entries;
}
function diffOperation(method, pathStr, oldOp, newOp, entries) {
    const prefix = `${method.toUpperCase()} ${pathStr}`;
    // Diff parameters
    diffParameters(prefix, oldOp.parameters || [], newOp.parameters || [], entries);
    // Diff request body
    diffRequestBody(prefix, oldOp.requestBody, newOp.requestBody, entries);
    // Diff responses
    diffResponses(prefix, oldOp.responses || {}, newOp.responses || {}, entries);
    // Diff summary/description
    if (oldOp.summary !== newOp.summary) {
        entries.push({
            type: 'changed',
            path: `${prefix}/summary`,
            description: `Summary changed for ${prefix}`,
            oldValue: oldOp.summary,
            newValue: newOp.summary,
            breaking: false,
        });
    }
    // Diff security
    const oldSecurity = JSON.stringify(oldOp.security || []);
    const newSecurity = JSON.stringify(newOp.security || []);
    if (oldSecurity !== newSecurity) {
        const addedSecurity = (newOp.security || []).length > (oldOp.security || []).length;
        entries.push({
            type: 'changed',
            path: `${prefix}/security`,
            description: addedSecurity
                ? `Security requirements added to ${prefix}`
                : `Security requirements changed for ${prefix}`,
            breaking: addedSecurity,
        });
    }
}
function diffParameters(prefix, oldParams, newParams, entries) {
    const oldMap = new Map(oldParams.map((p) => [`${p.in}:${p.name}`, p]));
    const newMap = new Map(newParams.map((p) => [`${p.in}:${p.name}`, p]));
    for (const [key, param] of newMap) {
        if (!oldMap.has(key)) {
            const p = param;
            entries.push({
                type: 'added',
                path: `${prefix}/parameters/${p.name}`,
                description: `New ${p.in} parameter "${p.name}" added to ${prefix}`,
                breaking: p.required === true,
            });
        }
    }
    for (const [key, param] of oldMap) {
        if (!newMap.has(key)) {
            const p = param;
            entries.push({
                type: 'removed',
                path: `${prefix}/parameters/${p.name}`,
                description: `${p.in} parameter "${p.name}" removed from ${prefix}`,
                breaking: true,
            });
        }
    }
    // Changed parameters
    for (const [key, newParam] of newMap) {
        if (oldMap.has(key)) {
            const oldParam = oldMap.get(key);
            const np = newParam;
            const op = oldParam;
            // Required changed
            if (!op.required && np.required) {
                entries.push({
                    type: 'changed',
                    path: `${prefix}/parameters/${np.name}`,
                    description: `Parameter "${np.name}" in ${prefix} changed from optional to required`,
                    breaking: true,
                });
            }
            else if (op.required && !np.required) {
                entries.push({
                    type: 'changed',
                    path: `${prefix}/parameters/${np.name}`,
                    description: `Parameter "${np.name}" in ${prefix} changed from required to optional`,
                    breaking: false,
                });
            }
            // Type changed
            const oldType = JSON.stringify(op.schema || {});
            const newType = JSON.stringify(np.schema || {});
            if (oldType !== newType) {
                entries.push({
                    type: 'changed',
                    path: `${prefix}/parameters/${np.name}/schema`,
                    description: `Type changed for parameter "${np.name}" in ${prefix}`,
                    oldValue: op.schema,
                    newValue: np.schema,
                    breaking: true,
                });
            }
        }
    }
}
function diffRequestBody(prefix, oldBody, newBody, entries) {
    if (!oldBody && newBody) {
        entries.push({
            type: 'added',
            path: `${prefix}/requestBody`,
            description: `Request body added to ${prefix}`,
            breaking: newBody.required === true,
        });
        return;
    }
    if (oldBody && !newBody) {
        entries.push({
            type: 'removed',
            path: `${prefix}/requestBody`,
            description: `Request body removed from ${prefix}`,
            breaking: true,
        });
        return;
    }
    if (!oldBody && !newBody)
        return;
    // Compare content schemas
    const oldSchema = JSON.stringify(oldBody.content || {});
    const newSchema = JSON.stringify(newBody.content || {});
    if (oldSchema !== newSchema) {
        entries.push({
            type: 'changed',
            path: `${prefix}/requestBody/content`,
            description: `Request body schema changed for ${prefix}`,
            breaking: true,
        });
    }
    // Required changed
    if (!oldBody.required && newBody.required) {
        entries.push({
            type: 'changed',
            path: `${prefix}/requestBody/required`,
            description: `Request body changed to required for ${prefix}`,
            breaking: true,
        });
    }
}
function diffResponses(prefix, oldResponses, newResponses, entries) {
    const allCodes = new Set([...Object.keys(oldResponses), ...Object.keys(newResponses)]);
    for (const code of allCodes) {
        if (!oldResponses[code] && newResponses[code]) {
            entries.push({
                type: 'added',
                path: `${prefix}/responses/${code}`,
                description: `Response ${code} added to ${prefix}`,
                breaking: false,
            });
        }
        else if (oldResponses[code] && !newResponses[code]) {
            entries.push({
                type: 'removed',
                path: `${prefix}/responses/${code}`,
                description: `Response ${code} removed from ${prefix}`,
                breaking: true,
            });
        }
        else if (oldResponses[code] && newResponses[code]) {
            const oldSchema = JSON.stringify(oldResponses[code]);
            const newSchema = JSON.stringify(newResponses[code]);
            if (oldSchema !== newSchema) {
                entries.push({
                    type: 'changed',
                    path: `${prefix}/responses/${code}`,
                    description: `Response ${code} schema changed for ${prefix}`,
                    oldValue: oldResponses[code],
                    newValue: newResponses[code],
                    breaking: code.startsWith('2'),
                });
            }
        }
    }
}
function diffSpecs(oldPath, newPath) {
    const oldSpec = loadSpec(oldPath);
    const newSpec = loadSpec(newPath);
    const entries = [];
    // Diff info
    if (oldSpec.info?.version !== newSpec.info?.version) {
        entries.push({
            type: 'changed',
            path: '/info/version',
            description: `API version changed: ${oldSpec.info?.version || 'N/A'} -> ${newSpec.info?.version || 'N/A'}`,
            oldValue: oldSpec.info?.version,
            newValue: newSpec.info?.version,
            breaking: false,
        });
    }
    if (oldSpec.info?.title !== newSpec.info?.title) {
        entries.push({
            type: 'changed',
            path: '/info/title',
            description: `API title changed: "${oldSpec.info?.title}" -> "${newSpec.info?.title}"`,
            oldValue: oldSpec.info?.title,
            newValue: newSpec.info?.title,
            breaking: false,
        });
    }
    // Diff servers
    const oldServers = JSON.stringify(oldSpec.servers || []);
    const newServers = JSON.stringify(newSpec.servers || []);
    if (oldServers !== newServers) {
        entries.push({
            type: 'changed',
            path: '/servers',
            description: 'Server configuration changed',
            breaking: false,
        });
    }
    // Diff paths (the main event)
    entries.push(...diffPaths(oldSpec.paths || {}, newSpec.paths || {}));
    const breakingChanges = entries.filter(e => e.breaking);
    const nonBreaking = entries.filter(e => !e.breaking);
    const added = entries.filter(e => e.type === 'added').length;
    const removed = entries.filter(e => e.type === 'removed').length;
    const changed = entries.filter(e => e.type === 'changed').length;
    const summary = entries.length === 0
        ? 'No differences found between the two specs.'
        : `${entries.length} change(s): ${added} added, ${removed} removed, ${changed} modified. ${breakingChanges.length} breaking change(s).`;
    return { entries, breakingChanges, nonBreaking, summary };
}
//# sourceMappingURL=differ.js.map