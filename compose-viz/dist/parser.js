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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseComposeFile = parseComposeFile;
exports.findEnvVarReferences = findEnvVarReferences;
exports.detectMissingEnvVars = detectMissingEnvVars;
exports.validateCompose = validateCompose;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const yaml_1 = __importDefault(require("yaml"));
function parsePorts(ports) {
    if (!ports)
        return [];
    return ports.map(p => {
        if (typeof p === 'number') {
            return { host: String(p), container: String(p) };
        }
        const str = String(p);
        const protoMatch = str.match(/\/(\w+)$/);
        const protocol = protoMatch ? protoMatch[1] : undefined;
        const clean = protocol ? str.replace(/\/\w+$/, '') : str;
        const parts = clean.split(':');
        if (parts.length === 1) {
            return { host: parts[0], container: parts[0], protocol };
        }
        if (parts.length === 2) {
            return { host: parts[0], container: parts[1], protocol };
        }
        // ip:hostPort:containerPort
        return { host: `${parts[0]}:${parts[1]}`, container: parts[2], protocol };
    });
}
function parseVolumes(volumes) {
    if (!volumes)
        return [];
    return volumes.map(v => {
        if (typeof v === 'string') {
            const parts = v.split(':');
            if (parts.length === 1) {
                return { source: parts[0], target: parts[0], type: 'volume' };
            }
            const src = parts[0];
            const tgt = parts[1];
            const isPath = src.startsWith('.') || src.startsWith('/') || src.startsWith('~');
            return { source: src, target: tgt, type: (isPath ? 'bind' : 'volume') };
        }
        if (typeof v === 'object') {
            return {
                source: v.source || '',
                target: v.target || '',
                type: v.type || 'volume',
            };
        }
        return { source: String(v), target: String(v), type: 'volume' };
    });
}
function parseEnvironment(env) {
    if (!env)
        return {};
    if (Array.isArray(env)) {
        const result = {};
        for (const item of env) {
            const str = String(item);
            const eqIdx = str.indexOf('=');
            if (eqIdx >= 0) {
                result[str.substring(0, eqIdx)] = str.substring(eqIdx + 1);
            }
            else {
                result[str] = '';
            }
        }
        return result;
    }
    if (typeof env === 'object') {
        const result = {};
        for (const [k, v] of Object.entries(env)) {
            result[k] = v != null ? String(v) : '';
        }
        return result;
    }
    return {};
}
function parseDependsOn(dep) {
    if (!dep)
        return [];
    if (Array.isArray(dep))
        return dep.map(String);
    if (typeof dep === 'object')
        return Object.keys(dep);
    return [];
}
function parseNetworks(nets) {
    if (!nets)
        return [];
    if (Array.isArray(nets))
        return nets.map(String);
    if (typeof nets === 'object')
        return Object.keys(nets);
    return [];
}
function parseLabels(labels) {
    if (!labels)
        return {};
    if (Array.isArray(labels)) {
        const result = {};
        for (const item of labels) {
            const str = String(item);
            const eqIdx = str.indexOf('=');
            if (eqIdx >= 0) {
                result[str.substring(0, eqIdx)] = str.substring(eqIdx + 1);
            }
            else {
                result[str] = '';
            }
        }
        return result;
    }
    if (typeof labels === 'object') {
        const result = {};
        for (const [k, v] of Object.entries(labels)) {
            result[k] = v != null ? String(v) : '';
        }
        return result;
    }
    return {};
}
function parseComposeFile(filePath) {
    const absPath = path.resolve(filePath);
    if (!fs.existsSync(absPath)) {
        throw new Error(`File not found: ${absPath}`);
    }
    const content = fs.readFileSync(absPath, 'utf-8');
    const raw = yaml_1.default.parse(content);
    if (!raw || typeof raw !== 'object') {
        throw new Error(`Invalid compose file: ${absPath}`);
    }
    const servicesRaw = raw.services || {};
    const services = Object.entries(servicesRaw).map(([name, svc]) => ({
        name,
        image: svc.image,
        build: svc.build,
        ports: parsePorts(svc.ports),
        volumes: parseVolumes(svc.volumes),
        networks: parseNetworks(svc.networks),
        depends_on: parseDependsOn(svc.depends_on),
        environment: parseEnvironment(svc.environment),
        envFile: svc.env_file ? (Array.isArray(svc.env_file) ? svc.env_file : [svc.env_file]) : [],
        command: svc.command ? (Array.isArray(svc.command) ? svc.command.join(' ') : String(svc.command)) : undefined,
        restart: svc.restart,
        healthcheck: svc.healthcheck,
        labels: parseLabels(svc.labels),
        deploy: svc.deploy,
    }));
    const networksRaw = raw.networks || {};
    const networks = Object.entries(networksRaw).map(([name, net]) => ({
        name,
        driver: net === null || net === void 0 ? void 0 : net.driver,
        external: net === null || net === void 0 ? void 0 : net.external,
    }));
    const volumesRaw = raw.volumes || {};
    const volumeDefs = Object.entries(volumesRaw).map(([name, vol]) => ({
        name,
        driver: vol === null || vol === void 0 ? void 0 : vol.driver,
        external: vol === null || vol === void 0 ? void 0 : vol.external,
    }));
    return {
        version: raw.version ? String(raw.version) : undefined,
        services,
        networks,
        volumes: volumeDefs,
        raw,
        filePath: absPath,
    };
}
function findEnvVarReferences(compose) {
    const content = fs.readFileSync(compose.filePath, 'utf-8');
    const matches = content.matchAll(/\$\{([A-Z_][A-Z0-9_]*?)(?::-[^}]*)?\}/g);
    const vars = new Set();
    for (const m of matches) {
        vars.add(m[1]);
    }
    // Also match $VAR (not in braces)
    const matches2 = content.matchAll(/\$([A-Z_][A-Z0-9_]*)/g);
    for (const m of matches2) {
        // Exclude ${...} which we already caught
        vars.add(m[1]);
    }
    return Array.from(vars);
}
function detectMissingEnvVars(compose) {
    const missing = [];
    const composeDir = path.dirname(compose.filePath);
    // Load .env file from compose directory if it exists
    const dotEnvPath = path.join(composeDir, '.env');
    const dotEnvVars = new Set();
    if (fs.existsSync(dotEnvPath)) {
        const dotEnvContent = fs.readFileSync(dotEnvPath, 'utf-8');
        for (const line of dotEnvContent.split('\n')) {
            const trimmed = line.trim();
            if (trimmed && !trimmed.startsWith('#')) {
                const eqIdx = trimmed.indexOf('=');
                if (eqIdx > 0) {
                    dotEnvVars.add(trimmed.substring(0, eqIdx).trim());
                }
            }
        }
    }
    // Get system env vars
    const systemVars = new Set(Object.keys(process.env));
    // Check each service for variable interpolation
    const content = fs.readFileSync(compose.filePath, 'utf-8');
    for (const service of compose.services) {
        // Find variables in the service block
        const serviceBlockRegex = new RegExp(`^\\s+${service.name}:`, 'm');
        const serviceMatch = serviceBlockRegex.exec(content);
        if (!serviceMatch)
            continue;
        const startIdx = serviceMatch.index;
        // Find next service at same indentation level or end of services
        const remaining = content.substring(startIdx);
        const lines = remaining.split('\n');
        let serviceContent = '';
        let firstLine = true;
        for (const line of lines) {
            if (firstLine) {
                serviceContent += line + '\n';
                firstLine = false;
                continue;
            }
            // If non-empty line at same or lower indentation, stop
            if (line.trim() && !line.startsWith('    ') && !line.startsWith('\t\t')) {
                break;
            }
            serviceContent += line + '\n';
        }
        // Find variable references
        const varMatches = serviceContent.matchAll(/\$\{([A-Z_][A-Z0-9_]*?)(?::-([^}]*))?\}/g);
        for (const m of varMatches) {
            const varName = m[1];
            const hasDefault = m[2] !== undefined;
            if (!hasDefault && !dotEnvVars.has(varName) && !systemVars.has(varName)) {
                missing.push({
                    variable: varName,
                    service: service.name,
                    source: 'compose interpolation',
                });
            }
        }
        // Check env_file references exist
        for (const envFile of service.envFile) {
            const envFilePath = path.resolve(composeDir, envFile);
            if (!fs.existsSync(envFilePath)) {
                missing.push({
                    variable: `[file: ${envFile}]`,
                    service: service.name,
                    source: 'env_file (file not found)',
                });
            }
        }
    }
    // Deduplicate
    const seen = new Set();
    return missing.filter(m => {
        const key = `${m.variable}:${m.service}`;
        if (seen.has(key))
            return false;
        seen.add(key);
        return true;
    });
}
function validateCompose(compose) {
    const issues = [];
    const serviceNames = new Set(compose.services.map(s => s.name));
    const definedNetworks = new Set(compose.networks.map(n => n.name));
    const definedVolumes = new Set(compose.volumes.map(v => v.name));
    if (compose.services.length === 0) {
        issues.push({ level: 'error', message: 'No services defined in compose file' });
    }
    for (const service of compose.services) {
        // Check depends_on references
        for (const dep of service.depends_on) {
            if (!serviceNames.has(dep)) {
                issues.push({
                    level: 'error',
                    message: `depends_on references undefined service "${dep}"`,
                    service: service.name,
                });
            }
        }
        // Check circular dependencies
        const visited = new Set();
        const stack = [service.name];
        while (stack.length > 0) {
            const current = stack.pop();
            if (visited.has(current)) {
                if (current === service.name) {
                    issues.push({
                        level: 'error',
                        message: `Circular dependency detected involving service`,
                        service: service.name,
                    });
                    break;
                }
                continue;
            }
            visited.add(current);
            const svc = compose.services.find(s => s.name === current);
            if (svc) {
                for (const dep of svc.depends_on) {
                    if (dep === service.name && current !== service.name) {
                        issues.push({
                            level: 'error',
                            message: `Circular dependency: ${service.name} -> ... -> ${current} -> ${service.name}`,
                            service: service.name,
                        });
                    }
                    else if (!visited.has(dep)) {
                        stack.push(dep);
                    }
                }
            }
        }
        // Check no image and no build
        if (!service.image && !service.build) {
            issues.push({
                level: 'error',
                message: `Service has neither "image" nor "build" specified`,
                service: service.name,
            });
        }
        // Check network references
        for (const net of service.networks) {
            if (definedNetworks.size > 0 && !definedNetworks.has(net)) {
                issues.push({
                    level: 'warning',
                    message: `References undefined network "${net}"`,
                    service: service.name,
                });
            }
        }
        // Check named volume references
        for (const vol of service.volumes) {
            if (vol.type === 'volume' && vol.source && !vol.source.startsWith('.') && !vol.source.startsWith('/')) {
                if (definedVolumes.size > 0 && !definedVolumes.has(vol.source)) {
                    // Could be an inline volume, just warn
                    issues.push({
                        level: 'warning',
                        message: `References volume "${vol.source}" not defined in top-level volumes`,
                        service: service.name,
                    });
                }
            }
        }
        // Check port conflicts within the service
        const hostPorts = new Set();
        for (const port of service.ports) {
            if (hostPorts.has(port.host)) {
                issues.push({
                    level: 'warning',
                    message: `Duplicate host port mapping: ${port.host}`,
                    service: service.name,
                });
            }
            hostPorts.add(port.host);
        }
    }
    // Check port conflicts across services
    const globalPorts = new Map();
    for (const service of compose.services) {
        for (const port of service.ports) {
            const existing = globalPorts.get(port.host);
            if (existing && existing !== service.name) {
                issues.push({
                    level: 'error',
                    message: `Port ${port.host} conflict between services "${existing}" and "${service.name}"`,
                });
            }
            globalPorts.set(port.host, service.name);
        }
    }
    return issues;
}
//# sourceMappingURL=parser.js.map