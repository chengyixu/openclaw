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
exports.findConfigFile = findConfigFile;
exports.loadConfig = loadConfig;
exports.generateSampleConfig = generateSampleConfig;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const CONFIG_FILENAMES = [
    'api-health.json',
    '.api-health.json',
    'api-health.yaml',
    '.api-health.yaml',
];
function findConfigFile(dir) {
    const searchDir = dir || process.cwd();
    for (const filename of CONFIG_FILENAMES) {
        const filepath = path.join(searchDir, filename);
        if (fs.existsSync(filepath)) {
            return filepath;
        }
    }
    return null;
}
function loadConfig(filepath) {
    const content = fs.readFileSync(filepath, 'utf-8');
    const config = JSON.parse(content);
    if (!config.endpoints || !Array.isArray(config.endpoints)) {
        throw new Error('Config must contain an "endpoints" array');
    }
    for (const endpoint of config.endpoints) {
        if (typeof endpoint === 'string') {
            continue; // Will be normalized
        }
        if (!endpoint.url) {
            throw new Error('Each endpoint must have a "url" field');
        }
    }
    // Normalize string endpoints
    config.endpoints = config.endpoints.map((ep) => {
        if (typeof ep === 'string') {
            return { url: ep };
        }
        return ep;
    });
    return config;
}
function generateSampleConfig() {
    const sample = {
        endpoints: [
            {
                url: 'https://api.github.com',
                name: 'GitHub API',
                expectedStatus: 200,
            },
            {
                url: 'https://httpbin.org/get',
                name: 'HTTPBin',
            },
            {
                url: 'https://jsonplaceholder.typicode.com/posts/1',
                name: 'JSONPlaceholder',
            },
        ],
        defaults: {
            timeout: 10000,
            method: 'GET',
        },
    };
    return JSON.stringify(sample, null, 2);
}
//# sourceMappingURL=config.js.map