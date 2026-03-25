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
exports.scanDependencies = scanDependencies;
exports.readLicenseText = readLicenseText;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
function extractLicense(pkg) {
    if (typeof pkg.license === "string")
        return pkg.license;
    if (typeof pkg.license === "object" && pkg.license?.type)
        return pkg.license.type;
    if (Array.isArray(pkg.licenses) && pkg.licenses.length > 0) {
        return pkg.licenses.map((l) => l.type || "Unknown").join(" OR ");
    }
    return "Unknown";
}
function extractRepository(pkg) {
    if (!pkg.repository)
        return null;
    if (typeof pkg.repository === "string")
        return pkg.repository;
    if (typeof pkg.repository === "object" && pkg.repository.url)
        return pkg.repository.url;
    return null;
}
function extractAuthor(pkg) {
    if (!pkg.author)
        return null;
    if (typeof pkg.author === "string")
        return pkg.author;
    if (typeof pkg.author === "object" && pkg.author.name) {
        return pkg.author.email ? `${pkg.author.name} <${pkg.author.email}>` : pkg.author.name;
    }
    return null;
}
function findLicenseFile(depPath) {
    const candidates = [
        "LICENSE",
        "LICENSE.md",
        "LICENSE.txt",
        "LICENCE",
        "LICENCE.md",
        "LICENCE.txt",
        "license",
        "license.md",
        "license.txt",
    ];
    for (const candidate of candidates) {
        const filePath = path.join(depPath, candidate);
        if (fs.existsSync(filePath))
            return filePath;
    }
    return null;
}
function getProductionDeps(projectRoot) {
    const pkgPath = path.join(projectRoot, "package.json");
    if (!fs.existsSync(pkgPath))
        return new Set();
    try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8"));
        return new Set(Object.keys(pkg.dependencies || {}));
    }
    catch {
        return new Set();
    }
}
function getAllDeclaredDeps(projectRoot) {
    const pkgPath = path.join(projectRoot, "package.json");
    if (!fs.existsSync(pkgPath))
        return { prod: new Set(), dev: new Set() };
    try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8"));
        return {
            prod: new Set(Object.keys(pkg.dependencies || {})),
            dev: new Set(Object.keys(pkg.devDependencies || {})),
        };
    }
    catch {
        return { prod: new Set(), dev: new Set() };
    }
}
function scanDependencies(projectRoot, options = {}) {
    const nodeModules = path.join(projectRoot, "node_modules");
    if (!fs.existsSync(nodeModules)) {
        console.error("Error: node_modules not found. Run `npm install` first.");
        process.exit(1);
    }
    const maxDepth = options.depth ?? 0; // 0 = direct only
    const productionOnly = options.production ?? false;
    const { prod: prodDeps, dev: devDeps } = getAllDeclaredDeps(projectRoot);
    const results = [];
    const visited = new Set();
    function scanDir(nmPath, currentDepth, isProduction) {
        if (currentDepth > maxDepth)
            return;
        if (!fs.existsSync(nmPath))
            return;
        let entries;
        try {
            entries = fs.readdirSync(nmPath);
        }
        catch {
            return;
        }
        for (const entry of entries) {
            if (entry === ".package-lock.json" || entry === ".cache")
                continue;
            // Handle scoped packages
            if (entry.startsWith("@")) {
                const scopePath = path.join(nmPath, entry);
                let scopedEntries;
                try {
                    scopedEntries = fs.readdirSync(scopePath);
                }
                catch {
                    continue;
                }
                for (const scopedEntry of scopedEntries) {
                    const fullName = `${entry}/${scopedEntry}`;
                    const depPath = path.join(scopePath, scopedEntry);
                    processDep(fullName, depPath, currentDepth, isProduction);
                }
            }
            else {
                const depPath = path.join(nmPath, entry);
                processDep(entry, depPath, currentDepth, isProduction);
            }
        }
    }
    function processDep(name, depPath, currentDepth, parentIsProduction) {
        const pkgJsonPath = path.join(depPath, "package.json");
        if (!fs.existsSync(pkgJsonPath))
            return;
        const realPath = fs.realpathSync(depPath);
        if (visited.has(realPath))
            return;
        visited.add(realPath);
        let pkg;
        try {
            pkg = JSON.parse(fs.readFileSync(pkgJsonPath, "utf-8"));
        }
        catch {
            return;
        }
        // Determine if this is a production dependency
        let isProduction;
        if (currentDepth === 0) {
            isProduction = prodDeps.has(name);
        }
        else {
            isProduction = parentIsProduction;
        }
        if (productionOnly && !isProduction)
            return;
        results.push({
            name: pkg.name || name,
            version: pkg.version || "0.0.0",
            license: extractLicense(pkg),
            licenseFile: findLicenseFile(depPath),
            repository: extractRepository(pkg),
            author: extractAuthor(pkg),
            path: depPath,
            depth: currentDepth,
            production: isProduction,
        });
        // Scan transitive dependencies
        if (currentDepth < maxDepth) {
            const subNodeModules = path.join(depPath, "node_modules");
            scanDir(subNodeModules, currentDepth + 1, isProduction);
        }
    }
    scanDir(nodeModules, 0, false);
    // Sort by name
    results.sort((a, b) => a.name.localeCompare(b.name));
    return results;
}
function readLicenseText(projectRoot, packageName) {
    // Try direct path
    const candidates = [
        path.join(projectRoot, "node_modules", packageName),
    ];
    // Handle scoped packages
    for (const depPath of candidates) {
        if (!fs.existsSync(depPath))
            continue;
        const licenseFile = findLicenseFile(depPath);
        if (licenseFile) {
            return fs.readFileSync(licenseFile, "utf-8");
        }
        // Fallback: try to read license from package.json
        const pkgPath = path.join(depPath, "package.json");
        if (fs.existsSync(pkgPath)) {
            try {
                const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8"));
                return `License: ${extractLicense(pkg)}\n(No LICENSE file found)`;
            }
            catch {
                // ignore
            }
        }
    }
    return null;
}
//# sourceMappingURL=scanner.js.map