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
exports.readLocalPackageJson = readLocalPackageJson;
exports.resolveTree = resolveTree;
exports.resolveFromPackageJson = resolveFromPackageJson;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const registry_1 = require("./registry");
const defaultOptions = {
    maxDepth: Infinity,
    includeDev: false,
    showSizes: false,
    showLicenses: false,
};
function readLocalPackageJson(filePath) {
    const target = filePath || path.join(process.cwd(), 'package.json');
    try {
        const raw = fs.readFileSync(target, 'utf-8');
        return JSON.parse(raw);
    }
    catch {
        return null;
    }
}
async function resolveTree(name, versionRange, opts = {}, visited = new Set(), depth = 0) {
    const options = { ...defaultOptions, ...opts };
    const node = {
        name,
        version: versionRange || '*',
        dependencies: [],
        depth,
    };
    const visitKey = name;
    if (visited.has(visitKey)) {
        node.isCircular = true;
        return node;
    }
    if (depth >= options.maxDepth) {
        return node;
    }
    visited.add(visitKey);
    const info = await (0, registry_1.fetchPackageInfo)(name);
    if (!info) {
        return node;
    }
    node.resolvedVersion = info.version;
    if (options.showLicenses) {
        node.license = info.license || 'UNKNOWN';
    }
    if (options.showSizes && info.dist?.unpackedSize) {
        node.size = info.dist.unpackedSize;
    }
    const deps = info.dependencies || {};
    const allDeps = Object.entries(deps).map(([n, v]) => [n, v, false]);
    if (options.includeDev && info.devDependencies) {
        for (const [n, v] of Object.entries(info.devDependencies)) {
            allDeps.push([n, v, true]);
        }
    }
    // Resolve children concurrently (batched to avoid hammering registry)
    const batchSize = 8;
    for (let i = 0; i < allDeps.length; i += batchSize) {
        const batch = allDeps.slice(i, i + batchSize);
        const results = await Promise.all(batch.map(async ([depName, depVersion, isDev]) => {
            const childVisited = new Set(visited);
            const child = await resolveTree(depName, depVersion, opts, childVisited, depth + 1);
            child.isDev = isDev;
            // Propagate circular detection from child's visited set
            if (childVisited.has(depName) && visited.has(depName)) {
                // Already handled
            }
            return child;
        }));
        node.dependencies.push(...results);
    }
    return node;
}
async function resolveFromPackageJson(pkgPath, opts = {}) {
    const pkg = readLocalPackageJson(pkgPath);
    if (!pkg) {
        throw new Error(`Could not read package.json at ${pkgPath || 'current directory'}`);
    }
    const root = {
        name: pkg.name || path.basename(process.cwd()),
        version: pkg.version || '0.0.0',
        resolvedVersion: pkg.version,
        dependencies: [],
        depth: 0,
    };
    const deps = pkg.dependencies || {};
    const allDeps = Object.entries(deps).map(([n, v]) => [n, v, false]);
    const options = { ...defaultOptions, ...opts };
    if (options.includeDev && pkg.devDependencies) {
        for (const [n, v] of Object.entries(pkg.devDependencies)) {
            allDeps.push([n, v, true]);
        }
    }
    const batchSize = 8;
    for (let i = 0; i < allDeps.length; i += batchSize) {
        const batch = allDeps.slice(i, i + batchSize);
        const results = await Promise.all(batch.map(async ([depName, depVersion, isDev]) => {
            const child = await resolveTree(depName, depVersion, opts, new Set([root.name]), 1);
            child.isDev = isDev;
            return child;
        }));
        root.dependencies.push(...results);
    }
    return root;
}
//# sourceMappingURL=resolver.js.map