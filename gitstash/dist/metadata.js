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
exports.loadMeta = loadMeta;
exports.saveMeta = saveMeta;
exports.addStashMeta = addStashMeta;
exports.findByName = findByName;
exports.searchByName = searchByName;
exports.removeByName = removeByName;
exports.toggleStar = toggleStar;
exports.getStarred = getStarred;
exports.cleanOlderThan = cleanOlderThan;
exports.getAllForRepo = getAllForRepo;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const os = __importStar(require("os"));
const META_DIR = path.join(os.homedir(), ".gitstash");
const META_FILE = path.join(META_DIR, "metadata.json");
function ensureDir() {
    if (!fs.existsSync(META_DIR)) {
        fs.mkdirSync(META_DIR, { recursive: true });
    }
}
function loadMeta() {
    ensureDir();
    if (!fs.existsSync(META_FILE)) {
        return { stashes: [] };
    }
    try {
        const raw = fs.readFileSync(META_FILE, "utf-8");
        return JSON.parse(raw);
    }
    catch {
        return { stashes: [] };
    }
}
function saveMeta(store) {
    ensureDir();
    fs.writeFileSync(META_FILE, JSON.stringify(store, null, 2), "utf-8");
}
function addStashMeta(name, hash, branch, repoPath) {
    const store = loadMeta();
    store.stashes.push({
        name,
        hash,
        branch,
        createdAt: new Date().toISOString(),
        starred: false,
        repoPath,
    });
    saveMeta(store);
}
function findByName(name, repoPath) {
    const store = loadMeta();
    return store.stashes.find((s) => s.name.toLowerCase() === name.toLowerCase() && s.repoPath === repoPath);
}
function searchByName(query, repoPath) {
    const store = loadMeta();
    const q = query.toLowerCase();
    return store.stashes.filter((s) => s.name.toLowerCase().includes(q) && s.repoPath === repoPath);
}
function removeByName(name, repoPath) {
    const store = loadMeta();
    const idx = store.stashes.findIndex((s) => s.name.toLowerCase() === name.toLowerCase() && s.repoPath === repoPath);
    if (idx === -1)
        return false;
    store.stashes.splice(idx, 1);
    saveMeta(store);
    return true;
}
function toggleStar(name, repoPath) {
    const store = loadMeta();
    const entry = store.stashes.find((s) => s.name.toLowerCase() === name.toLowerCase() && s.repoPath === repoPath);
    if (!entry)
        return false;
    entry.starred = !entry.starred;
    saveMeta(store);
    return true;
}
function getStarred(repoPath) {
    const store = loadMeta();
    return store.stashes.filter((s) => s.starred && s.repoPath === repoPath);
}
function cleanOlderThan(days, repoPath) {
    const store = loadMeta();
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    const removed = [];
    store.stashes = store.stashes.filter((s) => {
        if (s.repoPath !== repoPath)
            return true;
        const created = new Date(s.createdAt).getTime();
        if (created < cutoff && !s.starred) {
            removed.push(s.name);
            return false;
        }
        return true;
    });
    saveMeta(store);
    return removed;
}
function getAllForRepo(repoPath) {
    const store = loadMeta();
    return store.stashes.filter((s) => s.repoPath === repoPath);
}
//# sourceMappingURL=metadata.js.map