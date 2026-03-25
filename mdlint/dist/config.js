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
exports.applyDisabledRules = applyDisabledRules;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const types_1 = require("./types");
function loadConfig(dir) {
    const configPath = findConfigFile(dir);
    if (!configPath) {
        return { ...types_1.DEFAULT_CONFIG };
    }
    try {
        const raw = fs.readFileSync(configPath, "utf-8");
        const userConfig = JSON.parse(raw);
        // Merge user config with defaults
        const merged = { rules: { ...types_1.DEFAULT_CONFIG.rules } };
        if (userConfig.rules) {
            for (const [ruleName, ruleConfig] of Object.entries(userConfig.rules)) {
                if (merged.rules[ruleName]) {
                    merged.rules[ruleName] = {
                        ...merged.rules[ruleName],
                        ...ruleConfig,
                    };
                }
                else {
                    merged.rules[ruleName] = ruleConfig;
                }
            }
        }
        return merged;
    }
    catch {
        return { ...types_1.DEFAULT_CONFIG };
    }
}
function findConfigFile(dir) {
    let current = path.resolve(dir);
    while (true) {
        const configPath = path.join(current, ".mdlintrc.json");
        if (fs.existsSync(configPath)) {
            return configPath;
        }
        const parent = path.dirname(current);
        if (parent === current)
            break;
        current = parent;
    }
    return null;
}
function applyDisabledRules(config, disabled) {
    const result = {
        rules: { ...config.rules },
    };
    for (const ruleName of disabled) {
        if (result.rules[ruleName]) {
            result.rules[ruleName] = { ...result.rules[ruleName], enabled: false };
        }
    }
    return result;
}
//# sourceMappingURL=config.js.map