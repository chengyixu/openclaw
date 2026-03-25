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
exports.loadConfig = loadConfig;
exports.saveConfig = saveConfig;
exports.addIgnore = addIgnore;
exports.removeIgnore = removeIgnore;
exports.getIgnoreList = getIgnoreList;
exports.addHistory = addHistory;
exports.getHistory = getHistory;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const os = __importStar(require("os"));
const CONFIG_DIR = path.join(os.homedir(), '.npmaudit');
const CONFIG_FILE = path.join(CONFIG_DIR, 'config.json');
function ensureDir() {
    if (!fs.existsSync(CONFIG_DIR)) {
        fs.mkdirSync(CONFIG_DIR, { recursive: true });
    }
}
function loadConfig() {
    ensureDir();
    if (!fs.existsSync(CONFIG_FILE)) {
        return { ignoreList: [], history: [] };
    }
    try {
        const raw = fs.readFileSync(CONFIG_FILE, 'utf-8');
        return JSON.parse(raw);
    }
    catch {
        return { ignoreList: [], history: [] };
    }
}
function saveConfig(config) {
    ensureDir();
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), 'utf-8');
}
function addIgnore(id, reason) {
    const config = loadConfig();
    if (config.ignoreList.some((e) => e.id === id))
        return;
    const entry = {
        id,
        reason,
        addedAt: new Date().toISOString(),
    };
    config.ignoreList.push(entry);
    saveConfig(config);
}
function removeIgnore(id) {
    const config = loadConfig();
    const before = config.ignoreList.length;
    config.ignoreList = config.ignoreList.filter((e) => e.id !== id);
    saveConfig(config);
    return config.ignoreList.length < before;
}
function getIgnoreList() {
    return loadConfig().ignoreList;
}
function addHistory(entry) {
    const config = loadConfig();
    config.history.push(entry);
    // Keep last 100 entries
    if (config.history.length > 100) {
        config.history = config.history.slice(-100);
    }
    saveConfig(config);
}
function getHistory() {
    return loadConfig().history;
}
//# sourceMappingURL=store.js.map