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
exports.addItem = addItem;
exports.removeItem = removeItem;
exports.updateItem = updateItem;
exports.getItem = getItem;
exports.getAllItems = getAllItems;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const os = __importStar(require("os"));
const STORE_DIR = path.join(os.homedir(), '.pricemon');
const STORE_FILE = path.join(STORE_DIR, 'items.json');
function ensureStoreDir() {
    if (!fs.existsSync(STORE_DIR)) {
        fs.mkdirSync(STORE_DIR, { recursive: true });
    }
}
function loadStore() {
    ensureStoreDir();
    if (!fs.existsSync(STORE_FILE)) {
        return { items: [] };
    }
    try {
        const data = fs.readFileSync(STORE_FILE, 'utf-8');
        return JSON.parse(data);
    }
    catch {
        return { items: [] };
    }
}
function saveStore(store) {
    ensureStoreDir();
    fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2), 'utf-8');
}
function addItem(item) {
    const store = loadStore();
    store.items.push(item);
    saveStore(store);
}
function removeItem(id) {
    const store = loadStore();
    const idx = store.items.findIndex((i) => i.id === id);
    if (idx === -1)
        return false;
    store.items.splice(idx, 1);
    saveStore(store);
    return true;
}
function updateItem(id, updates) {
    const store = loadStore();
    const item = store.items.find((i) => i.id === id);
    if (item) {
        Object.assign(item, updates);
        saveStore(store);
    }
}
function getItem(id) {
    const store = loadStore();
    return store.items.find((i) => i.id === id);
}
function getAllItems() {
    return loadStore().items;
}
//# sourceMappingURL=store.js.map