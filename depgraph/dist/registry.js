"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.fetchPackageInfo = fetchPackageInfo;
exports.fetchAllVersions = fetchAllVersions;
exports.getLatestVersion = getLatestVersion;
exports.getPackageSize = getPackageSize;
exports.formatSize = formatSize;
const node_fetch_1 = __importDefault(require("node-fetch"));
const cache = new Map();
const versionsCache = new Map();
async function fetchPackageInfo(name, version) {
    const key = `${name}@${version || 'latest'}`;
    if (cache.has(key))
        return cache.get(key);
    try {
        const url = version
            ? `https://registry.npmjs.org/${encodeURIComponent(name)}/${version}`
            : `https://registry.npmjs.org/${encodeURIComponent(name)}/latest`;
        const res = await (0, node_fetch_1.default)(url, { timeout: 10000 });
        if (!res.ok)
            return null;
        const data = (await res.json());
        cache.set(key, data);
        return data;
    }
    catch {
        return null;
    }
}
async function fetchAllVersions(name) {
    if (versionsCache.has(name))
        return versionsCache.get(name);
    try {
        const url = `https://registry.npmjs.org/${encodeURIComponent(name)}`;
        const res = await (0, node_fetch_1.default)(url, { timeout: 10000 });
        if (!res.ok)
            return null;
        const data = (await res.json());
        versionsCache.set(name, data);
        return data;
    }
    catch {
        return null;
    }
}
async function getLatestVersion(name) {
    const data = await fetchAllVersions(name);
    if (!data || !data['dist-tags'])
        return null;
    return data['dist-tags'].latest || null;
}
async function getPackageSize(name, version) {
    const info = await fetchPackageInfo(name, version);
    if (!info || !info.dist)
        return null;
    return info.dist.unpackedSize || null;
}
function formatSize(bytes) {
    if (bytes < 1024)
        return `${bytes} B`;
    if (bytes < 1024 * 1024)
        return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
//# sourceMappingURL=registry.js.map