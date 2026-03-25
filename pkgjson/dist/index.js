#!/usr/bin/env node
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
const commander_1 = require("commander");
const chalk_1 = __importDefault(require("chalk"));
const cli_table3_1 = __importDefault(require("cli-table3"));
const semver = __importStar(require("semver"));
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const https = __importStar(require("https"));
const http = __importStar(require("http"));
const VERSION = "1.0.0";
// ── Helpers ──────────────────────────────────────────────────────────
function loadPackageJson(dir) {
    const target = path.resolve(dir || process.cwd(), "package.json");
    if (!fs.existsSync(target)) {
        console.error(chalk_1.default.red(`No package.json found at ${target}`));
        process.exit(1);
    }
    return JSON.parse(fs.readFileSync(target, "utf-8"));
}
function loadPackageLock(dir) {
    const target = path.resolve(dir || process.cwd(), "package-lock.json");
    if (!fs.existsSync(target))
        return null;
    return JSON.parse(fs.readFileSync(target, "utf-8"));
}
function jsonOut(data) {
    console.log(JSON.stringify(data, null, 2));
}
function fetchJson(url) {
    return new Promise((resolve, reject) => {
        const lib = url.startsWith("https") ? https : http;
        lib
            .get(url, { headers: { Accept: "application/json" } }, (res) => {
            if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                return fetchJson(res.headers.location).then(resolve, reject);
            }
            let body = "";
            res.on("data", (chunk) => (body += chunk));
            res.on("end", () => {
                try {
                    resolve(JSON.parse(body));
                }
                catch {
                    reject(new Error(`Invalid JSON from ${url}`));
                }
            });
        })
            .on("error", reject);
    });
}
function formatBytes(bytes) {
    if (bytes < 1024)
        return `${bytes} B`;
    if (bytes < 1024 * 1024)
        return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
// ── Commands ─────────────────────────────────────────────────────────
function prettyPrint(opts) {
    const pkg = loadPackageJson(opts.dir);
    if (opts.json) {
        jsonOut(pkg);
        return;
    }
    console.log();
    console.log(chalk_1.default.bold.cyan(`  ${pkg.name || "(unnamed)"}`), chalk_1.default.gray(`v${pkg.version || "0.0.0"}`));
    if (pkg.description)
        console.log(chalk_1.default.gray(`  ${pkg.description}`));
    console.log();
    if (pkg.license)
        console.log(`  ${chalk_1.default.bold("License:")}    ${pkg.license}`);
    if (pkg.author) {
        const author = typeof pkg.author === "string" ? pkg.author : pkg.author.name || "";
        console.log(`  ${chalk_1.default.bold("Author:")}     ${author}`);
    }
    if (pkg.repository) {
        const repo = typeof pkg.repository === "string" ? pkg.repository : pkg.repository.url || "";
        console.log(`  ${chalk_1.default.bold("Repository:")} ${repo}`);
    }
    if (pkg.homepage)
        console.log(`  ${chalk_1.default.bold("Homepage:")}   ${pkg.homepage}`);
    if (pkg.main)
        console.log(`  ${chalk_1.default.bold("Main:")}       ${pkg.main}`);
    if (pkg.bin) {
        const bins = typeof pkg.bin === "string" ? { [pkg.name || ""]: pkg.bin } : pkg.bin;
        console.log(`  ${chalk_1.default.bold("Binaries:")}   ${Object.keys(bins).join(", ")}`);
    }
    const depCount = Object.keys(pkg.dependencies || {}).length;
    const devCount = Object.keys(pkg.devDependencies || {}).length;
    const peerCount = Object.keys(pkg.peerDependencies || {}).length;
    console.log();
    console.log(`  ${chalk_1.default.bold("Dependencies:")}     ${depCount}`);
    console.log(`  ${chalk_1.default.bold("Dev Dependencies:")} ${devCount}`);
    if (peerCount > 0)
        console.log(`  ${chalk_1.default.bold("Peer Dependencies:")} ${peerCount}`);
    const scriptCount = Object.keys(pkg.scripts || {}).length;
    console.log(`  ${chalk_1.default.bold("Scripts:")}          ${scriptCount}`);
    console.log();
}
function listDeps(opts) {
    const pkg = loadPackageJson(opts.dir);
    const sections = [
        { title: "Dependencies", deps: pkg.dependencies || {}, color: chalk_1.default.green },
        { title: "Dev Dependencies", deps: pkg.devDependencies || {}, color: chalk_1.default.yellow },
        { title: "Peer Dependencies", deps: pkg.peerDependencies || {}, color: chalk_1.default.cyan },
        { title: "Optional Dependencies", deps: pkg.optionalDependencies || {}, color: chalk_1.default.magenta },
    ];
    if (opts.json) {
        const result = {};
        for (const s of sections) {
            if (Object.keys(s.deps).length > 0) {
                result[s.title] = s.deps;
            }
        }
        jsonOut(result);
        return;
    }
    let totalCount = 0;
    for (const section of sections) {
        const entries = Object.entries(section.deps);
        if (entries.length === 0)
            continue;
        totalCount += entries.length;
        console.log();
        console.log(chalk_1.default.bold(`  ${section.title} (${entries.length})`));
        console.log();
        const table = new cli_table3_1.default({
            chars: {
                top: "", "top-mid": "", "top-left": "", "top-right": "",
                bottom: "", "bottom-mid": "", "bottom-left": "", "bottom-right": "",
                left: "  ", "left-mid": "", mid: "", "mid-mid": "",
                right: "", "right-mid": "", middle: "  ",
            },
            style: { "padding-left": 0, "padding-right": 0 },
        });
        for (const [name, version] of entries.sort((a, b) => a[0].localeCompare(b[0]))) {
            table.push([section.color(name), chalk_1.default.gray(version)]);
        }
        console.log(table.toString());
    }
    console.log();
    console.log(chalk_1.default.bold(`  Total: ${totalCount} packages`));
    console.log();
}
function listScripts(opts) {
    const pkg = loadPackageJson(opts.dir);
    const scripts = pkg.scripts || {};
    const entries = Object.entries(scripts);
    if (opts.json) {
        jsonOut(scripts);
        return;
    }
    if (entries.length === 0) {
        console.log(chalk_1.default.yellow("\n  No scripts defined.\n"));
        return;
    }
    console.log();
    console.log(chalk_1.default.bold(`  Scripts (${entries.length})`));
    console.log();
    const table = new cli_table3_1.default({
        chars: {
            top: "", "top-mid": "", "top-left": "", "top-right": "",
            bottom: "", "bottom-mid": "", "bottom-left": "", "bottom-right": "",
            left: "  ", "left-mid": "", mid: "", "mid-mid": "",
            right: "", "right-mid": "", middle: "  ",
        },
        style: { "padding-left": 0, "padding-right": 0 },
        colWidths: [20, 60],
        wordWrap: true,
    });
    for (const [name, cmd] of entries) {
        table.push([chalk_1.default.cyan(name), chalk_1.default.gray(cmd)]);
    }
    console.log(table.toString());
    console.log();
}
async function packageInfo(name, opts) {
    try {
        const data = await fetchJson(`https://registry.npmjs.org/${encodeURIComponent(name)}`);
        if (data.error) {
            console.error(chalk_1.default.red(`  Error: ${data.error}`));
            process.exit(1);
        }
        const latest = data["dist-tags"]?.latest || "unknown";
        const versions = Object.keys(data.versions || {});
        if (opts.json) {
            jsonOut({
                name: data.name,
                description: data.description,
                latest,
                license: data.license,
                homepage: data.homepage,
                repository: data.repository?.url,
                totalVersions: versions.length,
                distTags: data["dist-tags"],
                maintainers: (data.maintainers || []).map((m) => m.name),
            });
            return;
        }
        console.log();
        console.log(chalk_1.default.bold.cyan(`  ${data.name}`), chalk_1.default.gray(`v${latest}`));
        if (data.description)
            console.log(chalk_1.default.gray(`  ${data.description}`));
        console.log();
        if (data.license)
            console.log(`  ${chalk_1.default.bold("License:")}      ${data.license}`);
        if (data.homepage)
            console.log(`  ${chalk_1.default.bold("Homepage:")}     ${data.homepage}`);
        if (data.repository?.url)
            console.log(`  ${chalk_1.default.bold("Repository:")}   ${data.repository.url}`);
        console.log(`  ${chalk_1.default.bold("Versions:")}     ${versions.length}`);
        console.log(`  ${chalk_1.default.bold("Latest:")}       ${latest}`);
        const tags = data["dist-tags"] || {};
        const tagEntries = Object.entries(tags).filter(([k]) => k !== "latest");
        if (tagEntries.length > 0) {
            console.log(`  ${chalk_1.default.bold("Tags:")}         ${tagEntries.map(([k, v]) => `${k}=${v}`).join(", ")}`);
        }
        const maintainers = (data.maintainers || []).map((m) => m.name);
        if (maintainers.length > 0) {
            console.log(`  ${chalk_1.default.bold("Maintainers:")}  ${maintainers.join(", ")}`);
        }
        console.log();
    }
    catch (err) {
        console.error(chalk_1.default.red(`  Failed to fetch package info: ${err.message}`));
        process.exit(1);
    }
}
async function checkOutdated(opts) {
    const pkg = loadPackageJson(opts.dir);
    const allDeps = {};
    for (const [name, ver] of Object.entries(pkg.dependencies || {})) {
        allDeps[name] = { version: ver, type: "prod" };
    }
    for (const [name, ver] of Object.entries(pkg.devDependencies || {})) {
        allDeps[name] = { version: ver, type: "dev" };
    }
    const names = Object.keys(allDeps);
    if (names.length === 0) {
        console.log(chalk_1.default.yellow("\n  No dependencies found.\n"));
        return;
    }
    console.log(chalk_1.default.gray(`\n  Checking ${names.length} packages...\n`));
    const results = [];
    // Fetch in batches of 10
    const batchSize = 10;
    for (let i = 0; i < names.length; i += batchSize) {
        const batch = names.slice(i, i + batchSize);
        const promises = batch.map(async (name) => {
            try {
                const data = await fetchJson(`https://registry.npmjs.org/${encodeURIComponent(name)}/latest`);
                const latestVersion = data.version;
                const currentRange = allDeps[name].version;
                const currentClean = semver.minVersion(currentRange)?.version || currentRange;
                if (latestVersion && currentClean !== latestVersion) {
                    let updateType = "patch";
                    if (semver.valid(currentClean) && semver.valid(latestVersion)) {
                        if (semver.major(latestVersion) > semver.major(currentClean))
                            updateType = "major";
                        else if (semver.minor(latestVersion) > semver.minor(currentClean))
                            updateType = "minor";
                    }
                    results.push({
                        name,
                        current: currentRange,
                        latest: latestVersion,
                        type: allDeps[name].type,
                        updateType,
                    });
                }
            }
            catch {
                // skip packages that fail to fetch
            }
        });
        await Promise.all(promises);
    }
    if (opts.json) {
        jsonOut(results);
        return;
    }
    if (results.length === 0) {
        console.log(chalk_1.default.green("  All dependencies are up to date!\n"));
        return;
    }
    results.sort((a, b) => {
        const order = { major: 0, minor: 1, patch: 2 };
        return (order[a.updateType] ?? 3) - (order[b.updateType] ?? 3) || a.name.localeCompare(b.name);
    });
    const table = new cli_table3_1.default({
        head: [
            chalk_1.default.bold("Package"),
            chalk_1.default.bold("Current"),
            chalk_1.default.bold("Latest"),
            chalk_1.default.bold("Type"),
            chalk_1.default.bold("Update"),
        ],
        style: { head: [], border: [] },
    });
    const colorMap = {
        major: chalk_1.default.red,
        minor: chalk_1.default.yellow,
        patch: chalk_1.default.green,
    };
    for (const r of results) {
        const colorFn = colorMap[r.updateType] || chalk_1.default.white;
        table.push([
            r.name,
            chalk_1.default.gray(r.current),
            colorFn(r.latest),
            chalk_1.default.gray(r.type),
            colorFn(r.updateType),
        ]);
    }
    console.log(table.toString());
    console.log();
    console.log(`  ${chalk_1.default.red("major")}: ${results.filter((r) => r.updateType === "major").length}  ` +
        `${chalk_1.default.yellow("minor")}: ${results.filter((r) => r.updateType === "minor").length}  ` +
        `${chalk_1.default.green("patch")}: ${results.filter((r) => r.updateType === "patch").length}`);
    console.log();
}
function estimateSize(opts) {
    const lockfile = loadPackageLock(opts.dir);
    if (!lockfile) {
        // Fallback: scan node_modules directly
        const nmDir = path.resolve(opts.dir || process.cwd(), "node_modules");
        if (!fs.existsSync(nmDir)) {
            console.error(chalk_1.default.red("  No package-lock.json or node_modules found."));
            process.exit(1);
        }
        let totalSize = 0;
        let fileCount = 0;
        let pkgCount = 0;
        function walkDir(dir) {
            let entries;
            try {
                entries = fs.readdirSync(dir, { withFileTypes: true });
            }
            catch {
                return;
            }
            for (const entry of entries) {
                const fullPath = path.join(dir, entry.name);
                if (entry.isDirectory()) {
                    if (entry.name === ".cache")
                        continue;
                    // Count top-level packages
                    if (dir === nmDir && !entry.name.startsWith(".")) {
                        if (entry.name.startsWith("@")) {
                            // Scoped package — count subdirs
                            try {
                                const scoped = fs.readdirSync(fullPath, { withFileTypes: true });
                                for (const s of scoped) {
                                    if (s.isDirectory())
                                        pkgCount++;
                                }
                            }
                            catch { /* skip */ }
                        }
                        else {
                            pkgCount++;
                        }
                    }
                    walkDir(fullPath);
                }
                else if (entry.isFile()) {
                    try {
                        const stat = fs.statSync(fullPath);
                        totalSize += stat.size;
                        fileCount++;
                    }
                    catch { /* skip */ }
                }
            }
        }
        walkDir(nmDir);
        if (opts.json) {
            jsonOut({ packages: pkgCount, files: fileCount, totalBytes: totalSize, totalFormatted: formatBytes(totalSize) });
            return;
        }
        console.log();
        console.log(chalk_1.default.bold("  node_modules Size Estimate"));
        console.log();
        console.log(`  ${chalk_1.default.bold("Packages:")}   ${pkgCount}`);
        console.log(`  ${chalk_1.default.bold("Files:")}      ${fileCount.toLocaleString()}`);
        console.log(`  ${chalk_1.default.bold("Total Size:")} ${chalk_1.default.cyan(formatBytes(totalSize))}`);
        console.log();
        return;
    }
    // Parse from lockfile (v2/v3 format with "packages")
    const packages = lockfile.packages || {};
    const entries = Object.entries(packages).filter(([key]) => key !== "");
    let totalSize = 0;
    let withSize = 0;
    const topPackages = [];
    for (const [key, val] of entries) {
        const pkg = val;
        // Estimate: use unpackedSize from resolved metadata if available
        // lockfile v3 doesn't always have size info, so we count packages
        if (pkg.resolved && typeof pkg.resolved === "string") {
            // We don't have size in lockfile typically, so fall back to node_modules scan
        }
    }
    // Since lockfile usually doesn't have size, scan node_modules
    const nmDir = path.resolve(opts.dir || process.cwd(), "node_modules");
    if (fs.existsSync(nmDir)) {
        let fileCount = 0;
        function walkDir(dir) {
            let dirEntries;
            try {
                dirEntries = fs.readdirSync(dir, { withFileTypes: true });
            }
            catch {
                return;
            }
            for (const entry of dirEntries) {
                const fullPath = path.join(dir, entry.name);
                if (entry.isDirectory()) {
                    if (entry.name === ".cache")
                        continue;
                    walkDir(fullPath);
                }
                else if (entry.isFile()) {
                    try {
                        const stat = fs.statSync(fullPath);
                        totalSize += stat.size;
                        fileCount++;
                    }
                    catch { /* skip */ }
                }
            }
        }
        walkDir(nmDir);
        if (opts.json) {
            jsonOut({
                packages: entries.length,
                files: fileCount,
                totalBytes: totalSize,
                totalFormatted: formatBytes(totalSize),
                source: "node_modules",
            });
            return;
        }
        console.log();
        console.log(chalk_1.default.bold("  node_modules Size Estimate"));
        console.log();
        console.log(`  ${chalk_1.default.bold("Packages:")}   ${entries.length} ${chalk_1.default.gray("(from package-lock.json)")}`);
        console.log(`  ${chalk_1.default.bold("Files:")}      ${fileCount.toLocaleString()}`);
        console.log(`  ${chalk_1.default.bold("Total Size:")} ${chalk_1.default.cyan(formatBytes(totalSize))}`);
        console.log();
    }
    else {
        if (opts.json) {
            jsonOut({ packages: entries.length, note: "no node_modules found; size unavailable" });
            return;
        }
        console.log();
        console.log(chalk_1.default.bold("  Package Count (from lockfile)"));
        console.log(`  ${chalk_1.default.bold("Packages:")} ${entries.length}`);
        console.log(chalk_1.default.gray("  Install dependencies to get size estimate."));
        console.log();
    }
}
// ── CLI ──────────────────────────────────────────────────────────────
const program = new commander_1.Command();
program
    .name("pkgjson")
    .description("Inspect and query package.json files")
    .version(VERSION)
    .option("--json", "Output as JSON")
    .option("-d, --dir <path>", "Target directory (default: cwd)")
    .action((opts) => {
    prettyPrint({ json: opts.json, dir: opts.dir });
});
program
    .command("deps")
    .description("List all dependencies with versions")
    .action(() => {
    const opts = program.opts();
    listDeps({ json: opts.json, dir: opts.dir });
});
program
    .command("scripts")
    .description("List all npm scripts")
    .action(() => {
    const opts = program.opts();
    listScripts({ json: opts.json, dir: opts.dir });
});
program
    .command("info <package>")
    .description("Query npm registry for package info")
    .action(async (name) => {
    const opts = program.opts();
    await packageInfo(name, { json: opts.json });
});
program
    .command("outdated")
    .description("Check which deps have newer versions")
    .action(async () => {
    const opts = program.opts();
    await checkOutdated({ json: opts.json, dir: opts.dir });
});
program
    .command("size")
    .description("Estimate total node_modules size")
    .action(() => {
    const opts = program.opts();
    estimateSize({ json: opts.json, dir: opts.dir });
});
program.parseAsync(process.argv).catch((err) => {
    console.error(chalk_1.default.red(err.message));
    process.exit(1);
});
