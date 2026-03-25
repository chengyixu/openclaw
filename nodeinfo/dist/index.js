#!/usr/bin/env node
"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const os_1 = __importDefault(require("os"));
const child_process_1 = require("child_process");
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const v8_1 = __importDefault(require("v8"));
// ─── Helpers ────────────────────────────────────────────────────────────────
function run(cmd) {
    try {
        return (0, child_process_1.execSync)(cmd, { encoding: "utf-8", timeout: 10000, stdio: ["pipe", "pipe", "pipe"] }).trim();
    }
    catch {
        return "";
    }
}
function which(bin) {
    return run(`which ${bin}`);
}
function formatBytes(bytes) {
    if (bytes === 0)
        return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
}
function formatUptime(seconds) {
    const d = Math.floor(seconds / 86400);
    const h = Math.floor((seconds % 86400) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const parts = [];
    if (d > 0)
        parts.push(`${d}d`);
    if (h > 0)
        parts.push(`${h}h`);
    parts.push(`${m}m`);
    return parts.join(" ");
}
// ─── Colors (no deps) ──────────────────────────────────────────────────────
const isColor = process.stdout.isTTY && !process.env.NO_COLOR;
const c = {
    bold: (s) => (isColor ? `\x1b[1m${s}\x1b[0m` : s),
    cyan: (s) => (isColor ? `\x1b[36m${s}\x1b[0m` : s),
    green: (s) => (isColor ? `\x1b[32m${s}\x1b[0m` : s),
    yellow: (s) => (isColor ? `\x1b[33m${s}\x1b[0m` : s),
    dim: (s) => (isColor ? `\x1b[2m${s}\x1b[0m` : s),
    red: (s) => (isColor ? `\x1b[31m${s}\x1b[0m` : s),
    magenta: (s) => (isColor ? `\x1b[35m${s}\x1b[0m` : s),
    blue: (s) => (isColor ? `\x1b[34m${s}\x1b[0m` : s),
};
function getNodeInfo() {
    const nodeVersion = process.version;
    const npmVersion = run("npm --version");
    const v8Version = process.versions.v8;
    const uvVersion = process.versions.uv;
    const opensslVersion = process.versions.openssl;
    const zlibVersion = process.versions.zlib;
    const icuVersion = process.versions.icu;
    return {
        "Node.js": nodeVersion,
        npm: npmVersion || "not found",
        V8: v8Version,
        libuv: uvVersion,
        OpenSSL: opensslVersion,
        zlib: zlibVersion,
        ICU: icuVersion || "not available",
        "Node.js Prefix": run("npm config get prefix") || process.execPath,
        "Node.js Binary": process.execPath,
    };
}
function getPackageManagers() {
    const managers = {};
    const npm = run("npm --version");
    if (npm)
        managers["npm"] = npm;
    const yarn = run("yarn --version");
    if (yarn)
        managers["yarn"] = yarn;
    const pnpm = run("pnpm --version");
    if (pnpm)
        managers["pnpm"] = pnpm;
    const bun = run("bun --version");
    if (bun)
        managers["bun"] = bun;
    const npx = run("npx --version");
    if (npx)
        managers["npx"] = npx;
    const corepack = run("corepack --version");
    if (corepack)
        managers["corepack"] = corepack;
    return managers;
}
function getSystemInfo() {
    return {
        Platform: `${os_1.default.platform()} (${os_1.default.type()})`,
        Architecture: os_1.default.arch(),
        "OS Release": os_1.default.release(),
        Hostname: os_1.default.hostname(),
        "CPU Model": os_1.default.cpus()[0]?.model || "unknown",
        "CPU Cores": os_1.default.cpus().length,
        Shell: process.env.SHELL || process.env.ComSpec || "unknown",
        Terminal: process.env.TERM_PROGRAM || process.env.TERM || "unknown",
        User: os_1.default.userInfo().username,
        Home: os_1.default.homedir(),
        Uptime: formatUptime(os_1.default.uptime()),
    };
}
function getMemoryInfo() {
    const totalMem = os_1.default.totalmem();
    const freeMem = os_1.default.freemem();
    const usedMem = totalMem - freeMem;
    const procMem = process.memoryUsage();
    const heapStats = v8_1.default.getHeapStatistics();
    return {
        "Total Memory": formatBytes(totalMem),
        "Free Memory": formatBytes(freeMem),
        "Used Memory": `${formatBytes(usedMem)} (${((usedMem / totalMem) * 100).toFixed(1)}%)`,
        "Process RSS": formatBytes(procMem.rss),
        "Heap Used": formatBytes(procMem.heapUsed),
        "Heap Total": formatBytes(procMem.heapTotal),
        "External Memory": formatBytes(procMem.external),
        "V8 Heap Limit": formatBytes(heapStats.heap_size_limit),
        "V8 Malloced": formatBytes(heapStats.malloced_memory),
    };
}
function getGlobalPackages() {
    const raw = run("npm ls -g --depth=0 --json");
    if (!raw)
        return [];
    try {
        const parsed = JSON.parse(raw);
        const deps = parsed.dependencies || {};
        return Object.entries(deps).map(([name, info]) => `${name}@${info.version || "unknown"}`);
    }
    catch {
        // Fallback: parse text output
        const text = run("npm ls -g --depth=0 --parseable");
        if (!text)
            return [];
        return text
            .split("\n")
            .filter((l) => l && !l.endsWith("/lib"))
            .map((l) => path_1.default.basename(l));
    }
}
function getNodeFlags() {
    const flags = {};
    // Check common environment flags
    if (process.env.NODE_OPTIONS)
        flags["NODE_OPTIONS"] = process.env.NODE_OPTIONS;
    if (process.env.NODE_ENV)
        flags["NODE_ENV"] = process.env.NODE_ENV;
    if (process.env.NODE_PATH)
        flags["NODE_PATH"] = process.env.NODE_PATH;
    if (process.env.NODE_DEBUG)
        flags["NODE_DEBUG"] = process.env.NODE_DEBUG;
    if (process.env.NODE_EXTRA_CA_CERTS)
        flags["NODE_EXTRA_CA_CERTS"] = process.env.NODE_EXTRA_CA_CERTS;
    // Process features
    flags["Debug Build"] = process.features?.debug ?? false;
    flags["Inspector"] = process.features?.inspector ?? true;
    flags["TLS/SNI"] = process.features?.tls_sni ?? true;
    flags["IPv6"] = process.features?.ipv6 ?? true;
    return flags;
}
function getV8Info() {
    const heapStats = v8_1.default.getHeapStatistics();
    return {
        "V8 Version": process.versions.v8,
        "Heap Size Limit": formatBytes(heapStats.heap_size_limit),
        "Total Heap Size": formatBytes(heapStats.total_heap_size),
        "Used Heap Size": formatBytes(heapStats.used_heap_size),
        "Total Physical": formatBytes(heapStats.total_physical_size),
        "Number of Contexts": heapStats.number_of_native_contexts,
        "Number of Detached": heapStats.number_of_detached_contexts,
    };
}
function getTypeScriptInfo() {
    const globalTs = run("tsc --version");
    const localTs = run("npx tsc --version 2>/dev/null");
    if (!globalTs && !localTs)
        return null;
    const info = {};
    if (globalTs)
        info["Global tsc"] = globalTs.replace("Version ", "");
    if (localTs && localTs !== globalTs)
        info["Local tsc"] = localTs.replace("Version ", "");
    // Check for tsconfig
    if (fs_1.default.existsSync(path_1.default.join(process.cwd(), "tsconfig.json"))) {
        info["tsconfig.json"] = "found in cwd";
        try {
            const tsconfig = JSON.parse(fs_1.default.readFileSync(path_1.default.join(process.cwd(), "tsconfig.json"), "utf-8"));
            if (tsconfig.compilerOptions?.target)
                info["Target"] = tsconfig.compilerOptions.target;
            if (tsconfig.compilerOptions?.module)
                info["Module"] = tsconfig.compilerOptions.module;
            if (tsconfig.compilerOptions?.strict !== undefined)
                info["Strict"] = tsconfig.compilerOptions.strict;
        }
        catch {
            // ignore parse errors
        }
    }
    return info;
}
function getProjectInfo() {
    const pkgPath = path_1.default.join(process.cwd(), "package.json");
    if (!fs_1.default.existsSync(pkgPath))
        return null;
    try {
        const pkg = JSON.parse(fs_1.default.readFileSync(pkgPath, "utf-8"));
        const info = {};
        if (pkg.name)
            info["Name"] = pkg.name;
        if (pkg.version)
            info["Version"] = pkg.version;
        if (pkg.description)
            info["Description"] = pkg.description;
        if (pkg.license)
            info["License"] = pkg.license;
        if (pkg.main)
            info["Main"] = pkg.main;
        if (pkg.type)
            info["Type"] = pkg.type;
        const depCount = Object.keys(pkg.dependencies || {}).length;
        const devDepCount = Object.keys(pkg.devDependencies || {}).length;
        const peerDepCount = Object.keys(pkg.peerDependencies || {}).length;
        info["Dependencies"] = depCount;
        info["Dev Dependencies"] = devDepCount;
        if (peerDepCount > 0)
            info["Peer Dependencies"] = peerDepCount;
        if (pkg.engines) {
            Object.entries(pkg.engines).forEach(([engine, ver]) => {
                info[`Engine: ${engine}`] = ver;
            });
        }
        if (pkg.scripts) {
            info["Scripts"] = Object.keys(pkg.scripts).join(", ");
        }
        // Lock file detection
        if (fs_1.default.existsSync(path_1.default.join(process.cwd(), "package-lock.json")))
            info["Lock File"] = "package-lock.json";
        else if (fs_1.default.existsSync(path_1.default.join(process.cwd(), "yarn.lock")))
            info["Lock File"] = "yarn.lock";
        else if (fs_1.default.existsSync(path_1.default.join(process.cwd(), "pnpm-lock.yaml")))
            info["Lock File"] = "pnpm-lock.yaml";
        else if (fs_1.default.existsSync(path_1.default.join(process.cwd(), "bun.lockb")))
            info["Lock File"] = "bun.lockb";
        else
            info["Lock File"] = "none";
        return info;
    }
    catch {
        return null;
    }
}
const NODE_VERSION_FEATURES = [
    {
        version: 12,
        features: [
            "ES2019 support",
            "Private class fields (stage 3)",
            "Worker Threads stable",
            "Default HTTP parser: llhttp",
            "Diagnostic Reports",
            "Heap dumps via v8.writeHeapSnapshot()",
        ],
    },
    {
        version: 14,
        features: [
            "ES2020 support",
            "Optional Chaining (?.)",
            "Nullish Coalescing (??)",
            "Intl.DisplayNames",
            "Top-Level Await (experimental)",
            "AsyncLocalStorage stable",
            "WASI experimental support",
        ],
    },
    {
        version: 16,
        features: [
            "V8 9.0+",
            "Regex match indices (/d flag)",
            "Timers Promises API stable",
            "fs.rm() stable",
            "Web Crypto API",
            "npm 7 with workspaces",
            "Apple Silicon native",
            "Corepack included",
        ],
    },
    {
        version: 18,
        features: [
            "Fetch API (global)",
            "Web Streams API",
            "Test Runner (node:test)",
            "Watch mode (--watch)",
            "Build-time user-land snapshot",
            "V8 10.1+",
            "Prefix-only core modules (node:)",
            "Blob and BroadcastChannel globals",
            "Improved ESM loader hooks",
        ],
    },
    {
        version: 20,
        features: [
            "Permission Model (--experimental-permission)",
            "Stable Test Runner",
            "V8 11.3+",
            "Single executable applications (SEA)",
            "URL.canParse()",
            "Import attributes (import ... with {})",
            "Ada URL parser (faster)",
            ".env file support (--env-file)",
            "WebSocket client (experimental)",
            "Module customization hooks stable",
        ],
    },
    {
        version: 21,
        features: [
            "V8 11.8+",
            "Stable fetch & WebStreams",
            "Built-in WebSocket client",
            "Module.register() for loader hooks",
            "fs.glob() experimental",
            "navigator.hardwareConcurrency",
            "Array grouping (Object.groupBy)",
            "Flush headers on response",
        ],
    },
    {
        version: 22,
        features: [
            "V8 12.4+",
            "require() ESM modules (experimental)",
            "WebSocket stable",
            "node --run <script>",
            "Watch mode stable",
            "Glob patterns in fs (stable)",
            "Stream.compose()",
            "Maglev compiler enabled",
            "node:sqlite module",
        ],
    },
    {
        version: 23,
        features: [
            "V8 12.9+",
            "require(esm) unflagged",
            "Stable WebSocket",
            "Module syntax detection",
            "Improved test runner",
        ],
    },
    {
        version: 24,
        features: [
            "V8 13.6+",
            "URLPattern global",
            "Stable Permission Model",
            "AsyncContext API",
            "Enhanced diagnostics",
        ],
    },
];
function compareVersions(v1, v2) {
    const low = Math.min(v1, v2);
    const high = Math.max(v1, v2);
    console.log("");
    console.log(c.bold(c.cyan(`  Node.js Feature Comparison: v${low} vs v${high}`)));
    console.log(c.dim("  ─".repeat(25)));
    const lowFeatures = NODE_VERSION_FEATURES.filter((f) => f.version <= low);
    const diffFeatures = NODE_VERSION_FEATURES.filter((f) => f.version > low && f.version <= high);
    if (diffFeatures.length === 0) {
        console.log(c.yellow("\n  No major feature differences found between these versions."));
        console.log(c.dim("  (Both versions may be too old or too new for our database)\n"));
        return;
    }
    // Features in both
    console.log(c.green(`\n  Features available in both v${low} and v${high}:`));
    lowFeatures.forEach((vf) => {
        vf.features.forEach((f) => console.log(c.dim(`    - ${f}`)));
    });
    // Features only in higher
    console.log(c.yellow(`\n  New features in v${high} (not in v${low}):`));
    diffFeatures.forEach((vf) => {
        console.log(c.bold(`\n  Node.js ${vf.version}:`));
        vf.features.forEach((f) => console.log(c.green(`    + ${f}`)));
    });
    // Summary
    const totalNew = diffFeatures.reduce((sum, vf) => sum + vf.features.length, 0);
    console.log(c.bold(`\n  Summary: ${totalNew} new features/changes across ${diffFeatures.length} major version(s)\n`));
}
function collectAll() {
    return {
        node: getNodeInfo(),
        packageManagers: getPackageManagers(),
        system: getSystemInfo(),
        memory: getMemoryInfo(),
        globalPackages: getGlobalPackages(),
        flags: getNodeFlags(),
        v8: getV8Info(),
        typescript: getTypeScriptInfo(),
        project: getProjectInfo(),
    };
}
// ─── Pretty Print ───────────────────────────────────────────────────────────
function printSection(title, data, color = c.cyan) {
    console.log("");
    console.log(c.bold(color(`  ${title}`)));
    console.log(c.dim("  ─".repeat(25)));
    Object.entries(data).forEach(([key, value]) => {
        if (value === undefined || value === null)
            return;
        const val = typeof value === "boolean" ? (value ? c.green("yes") : c.red("no")) : String(value);
        console.log(`  ${c.dim(key.padEnd(22))} ${val}`);
    });
}
function printBanner() {
    console.log("");
    console.log(c.bold(c.green("  nodeinfo-cli v1.0.0")));
    console.log(c.dim("  Comprehensive Node.js environment info"));
    console.log(c.dim("  ═".repeat(25)));
}
function printHelp() {
    console.log(`
${c.bold("nodeinfo-cli")} — Comprehensive Node.js environment info

${c.bold("Usage:")}
  nodeinfo                    Show all environment info
  nodeinfo --json             Output as JSON
  nodeinfo compare <v1> <v2>  Compare features between Node versions
  nodeinfo --help             Show this help

${c.bold("Options:")}
  --json      Output all info as JSON
  --no-color  Disable colored output
  --help, -h  Show help

${c.bold("Examples:")}
  nodeinfo
  nodeinfo --json
  nodeinfo compare 18 20
  nodeinfo compare 16 22
`);
}
// ─── Main ───────────────────────────────────────────────────────────────────
function main() {
    const args = process.argv.slice(2);
    // Help
    if (args.includes("--help") || args.includes("-h")) {
        printHelp();
        return;
    }
    // Compare mode
    if (args[0] === "compare") {
        const v1 = parseInt(args[1], 10);
        const v2 = parseInt(args[2], 10);
        if (isNaN(v1) || isNaN(v2)) {
            console.error(c.red("\n  Error: Please provide two Node.js major version numbers."));
            console.error(c.dim("  Example: nodeinfo compare 18 20\n"));
            process.exit(1);
        }
        compareVersions(v1, v2);
        return;
    }
    // JSON mode
    if (args.includes("--json")) {
        const data = collectAll();
        console.log(JSON.stringify(data, null, 2));
        return;
    }
    // Full info (default)
    printBanner();
    const info = collectAll();
    printSection("Node.js Runtime", info.node, c.green);
    printSection("Package Managers", info.packageManagers, c.yellow);
    printSection("System", info.system, c.cyan);
    printSection("Memory", info.memory, c.magenta);
    // Global packages
    console.log("");
    console.log(c.bold(c.blue("  Global Packages")));
    console.log(c.dim("  ─".repeat(25)));
    if (info.globalPackages.length === 0) {
        console.log(c.dim("  (none found)"));
    }
    else {
        // Print in columns
        const cols = 3;
        const colWidth = 30;
        for (let i = 0; i < info.globalPackages.length; i += cols) {
            const row = info.globalPackages.slice(i, i + cols);
            console.log("  " + row.map((p) => c.dim(p.padEnd(colWidth))).join(""));
        }
        console.log(c.dim(`  (${info.globalPackages.length} packages total)`));
    }
    printSection("Node.js Flags & Features", info.flags, c.yellow);
    printSection("V8 Engine", info.v8, c.red);
    if (info.typescript) {
        printSection("TypeScript", info.typescript, c.blue);
    }
    if (info.project) {
        printSection("Project (package.json)", info.project, c.green);
    }
    else {
        console.log("");
        console.log(c.dim("  No package.json found in current directory"));
    }
    console.log("");
    console.log(c.dim("  ═".repeat(25)));
    console.log(c.dim("  Generated by nodeinfo-cli | github.com/chengyixu/nodeinfo-cli"));
    console.log("");
}
main();
//# sourceMappingURL=index.js.map