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
exports.loadStore = loadStore;
exports.saveStore = saveStore;
exports.addSnippet = addSnippet;
exports.getSnippetById = getSnippetById;
exports.deleteSnippet = deleteSnippet;
exports.updateSnippetTags = updateSnippetTags;
exports.getAllSnippets = getAllSnippets;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const os = __importStar(require("os"));
const crypto = __importStar(require("crypto"));
const STORE_DIR = path.join(os.homedir(), '.snippets');
const STORE_FILE = path.join(STORE_DIR, 'snippets.json');
function ensureStoreDir() {
    if (!fs.existsSync(STORE_DIR)) {
        fs.mkdirSync(STORE_DIR, { recursive: true });
    }
}
function generateId() {
    return crypto.randomBytes(4).toString('hex');
}
function loadStore() {
    ensureStoreDir();
    if (!fs.existsSync(STORE_FILE)) {
        return { version: 1, snippets: [] };
    }
    const raw = fs.readFileSync(STORE_FILE, 'utf-8');
    return JSON.parse(raw);
}
function saveStore(store) {
    ensureStoreDir();
    fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2), 'utf-8');
}
function addSnippet(title, code, language, tags = [], source) {
    const store = loadStore();
    const now = new Date().toISOString();
    const snippet = {
        id: generateId(),
        title,
        code,
        language,
        tags,
        createdAt: now,
        updatedAt: now,
        source,
    };
    store.snippets.push(snippet);
    saveStore(store);
    return snippet;
}
function getSnippetById(id) {
    const store = loadStore();
    return store.snippets.find(s => s.id === id);
}
function deleteSnippet(id) {
    const store = loadStore();
    const idx = store.snippets.findIndex(s => s.id === id);
    if (idx === -1)
        return false;
    store.snippets.splice(idx, 1);
    saveStore(store);
    return true;
}
function updateSnippetTags(id, tags) {
    const store = loadStore();
    const snippet = store.snippets.find(s => s.id === id);
    if (!snippet)
        return undefined;
    snippet.tags = tags;
    snippet.updatedAt = new Date().toISOString();
    saveStore(store);
    return snippet;
}
function getAllSnippets() {
    return loadStore().snippets;
}
//# sourceMappingURL=store.js.map