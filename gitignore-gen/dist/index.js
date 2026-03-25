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
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const https = __importStar(require("https"));
const os = __importStar(require("os"));
const bundled_templates_1 = require("./bundled-templates");
const CACHE_DIR = path.join(os.homedir(), ".cache", "gitignore-gen");
const CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours
const API_BASE = "https://api.github.com/gitignore/templates";
// ── HTTP helper (no external fetch dependency) ──────────────────────
function httpGet(url) {
    return new Promise((resolve, reject) => {
        https
            .get(url, {
            headers: {
                "User-Agent": "gitignore-gen-cli",
                Accept: "application/vnd.github.v3+json",
            },
        }, (res) => {
            if (res.statusCode &&
                res.statusCode >= 300 &&
                res.statusCode < 400 &&
                res.headers.location) {
                return httpGet(res.headers.location).then(resolve, reject);
            }
            if (res.statusCode && res.statusCode >= 400) {
                return reject(new Error(`HTTP ${res.statusCode} for ${url}`));
            }
            let data = "";
            res.on("data", (chunk) => (data += chunk));
            res.on("end", () => resolve(data));
            res.on("error", reject);
        })
            .on("error", reject);
    });
}
// ── Cache helpers ───────────────────────────────────────────────────
function ensureCacheDir() {
    if (!fs.existsSync(CACHE_DIR)) {
        fs.mkdirSync(CACHE_DIR, { recursive: true });
    }
}
function cacheGet(key) {
    const file = path.join(CACHE_DIR, `${key}.json`);
    if (!fs.existsSync(file))
        return null;
    try {
        const stat = fs.statSync(file);
        if (Date.now() - stat.mtimeMs > CACHE_TTL) {
            fs.unlinkSync(file);
            return null;
        }
        return fs.readFileSync(file, "utf-8");
    }
    catch {
        return null;
    }
}
function cacheSet(key, value) {
    ensureCacheDir();
    fs.writeFileSync(path.join(CACHE_DIR, `${key}.json`), value, "utf-8");
}
// ── GitHub API wrappers ─────────────────────────────────────────────
async function fetchTemplateList() {
    const cached = cacheGet("_template_list");
    if (cached)
        return JSON.parse(cached);
    try {
        const data = await httpGet(API_BASE);
        const list = JSON.parse(data);
        cacheSet("_template_list", JSON.stringify(list));
        return list;
    }
    catch {
        // Fallback to bundled template list
        return bundled_templates_1.BUNDLED_TEMPLATE_LIST;
    }
}
async function fetchTemplate(name) {
    const cacheKey = `template_${name.toLowerCase()}`;
    const cached = cacheGet(cacheKey);
    if (cached) {
        const parsed = JSON.parse(cached);
        return parsed.source;
    }
    try {
        const data = await httpGet(`${API_BASE}/${encodeURIComponent(name)}`);
        const parsed = JSON.parse(data);
        cacheSet(cacheKey, data);
        return parsed.source;
    }
    catch {
        // Fallback to bundled templates
        if (bundled_templates_1.BUNDLED_TEMPLATES[name]) {
            return bundled_templates_1.BUNDLED_TEMPLATES[name];
        }
        throw new Error(`Template "${name}" not found (API unavailable, not in bundled templates)`);
    }
}
// ── Name resolution ─────────────────────────────────────────────────
// Common aliases → GitHub template names
const ALIASES = {
    node: ["Node"],
    nodejs: ["Node"],
    js: ["Node"],
    javascript: ["Node"],
    ts: ["Node"],
    typescript: ["Node"],
    python: ["Python"],
    py: ["Python"],
    java: ["Java"],
    rust: ["Rust"],
    go: ["Go"],
    golang: ["Go"],
    ruby: ["Ruby"],
    rb: ["Ruby"],
    rails: ["Rails"],
    swift: ["Swift"],
    kotlin: ["Kotlin"],
    csharp: ["VisualStudio"],
    "c#": ["VisualStudio"],
    "c++": ["C++"],
    cpp: ["C++"],
    c: ["C"],
    react: ["Node"],
    vue: ["Node"],
    angular: ["Node"],
    nextjs: ["Node"],
    django: ["Python"],
    flask: ["Python"],
    laravel: ["Laravel"],
    php: ["Laravel"],
    dart: ["Dart"],
    flutter: ["Dart"],
    elixir: ["Elixir"],
    erlang: ["Erlang"],
    haskell: ["Haskell"],
    scala: ["Scala"],
    clojure: ["Clojure"],
    lua: ["Lua"],
    r: ["R"],
    tex: ["TeX"],
    latex: ["TeX"],
    unity: ["Unity"],
    unreal: ["UnrealEngine"],
    android: ["Android"],
    ios: ["Swift"],
    macos: ["Swift"],
    terraform: ["Terraform"],
    sass: ["Sass"],
    less: ["Less"],
};
async function resolveNames(inputs) {
    const templates = await fetchTemplateList();
    const templateLower = templates.map((t) => t.toLowerCase());
    const resolved = [];
    for (const input of inputs) {
        const lower = input.toLowerCase();
        // 1. Check aliases
        if (ALIASES[lower]) {
            for (const a of ALIASES[lower]) {
                if (!resolved.includes(a))
                    resolved.push(a);
            }
            continue;
        }
        // 2. Exact match (case-insensitive)
        const exactIdx = templateLower.indexOf(lower);
        if (exactIdx !== -1) {
            if (!resolved.includes(templates[exactIdx])) {
                resolved.push(templates[exactIdx]);
            }
            continue;
        }
        // 3. Partial match
        const partial = templates.filter((t) => t.toLowerCase().includes(lower));
        if (partial.length === 1) {
            if (!resolved.includes(partial[0]))
                resolved.push(partial[0]);
            continue;
        }
        if (partial.length > 1) {
            console.error(chalk_1.default.yellow(`⚠ "${input}" matched multiple templates: ${partial.join(", ")}. Using first match.`));
            if (!resolved.includes(partial[0]))
                resolved.push(partial[0]);
            continue;
        }
        console.error(chalk_1.default.red(`✗ No template found for "${input}". Use --list to see available templates.`));
    }
    return resolved;
}
// ── Auto-detect project type ────────────────────────────────────────
function detectProjectTypes(dir) {
    const detected = [];
    const files = new Set();
    try {
        for (const f of fs.readdirSync(dir)) {
            files.add(f.toLowerCase());
        }
    }
    catch {
        return detected;
    }
    if (files.has("package.json") || files.has("yarn.lock") || files.has("pnpm-lock.yaml")) {
        detected.push("Node");
    }
    if (files.has("requirements.txt") ||
        files.has("setup.py") ||
        files.has("pyproject.toml") ||
        files.has("pipfile")) {
        detected.push("Python");
    }
    if (files.has("go.mod") || files.has("go.sum")) {
        detected.push("Go");
    }
    if (files.has("cargo.toml")) {
        detected.push("Rust");
    }
    if (files.has("pom.xml") || files.has("build.gradle") || files.has("build.gradle.kts")) {
        detected.push("Java");
    }
    if (files.has("gemfile") || files.has("rakefile")) {
        detected.push("Ruby");
    }
    if (files.has("composer.json")) {
        detected.push("Laravel");
    }
    if (files.has("pubspec.yaml")) {
        detected.push("Dart");
    }
    if (files.has("mix.exs")) {
        detected.push("Elixir");
    }
    if (files.has("package.swift")) {
        detected.push("Swift");
    }
    if (files.has("cmakelists.txt") || files.has("makefile")) {
        detected.push("C++");
    }
    if (files.has("terraform.tf") || files.has("main.tf")) {
        detected.push("Terraform");
    }
    // Check for .sln / .csproj
    try {
        const allFiles = fs.readdirSync(dir);
        if (allFiles.some((f) => f.endsWith(".sln") || f.endsWith(".csproj"))) {
            detected.push("VisualStudio");
        }
    }
    catch {
        // ignore
    }
    return detected;
}
// ── Merge & deduplicate gitignore contents ──────────────────────────
function mergeTemplates(contents) {
    const header = [
        "# =============================================================================",
        "# Generated by gitignore-gen (https://www.npmjs.com/package/gitignore-gen)",
        `# Templates: ${contents.map((c) => c.name).join(", ")}`,
        `# Generated: ${new Date().toISOString().split("T")[0]}`,
        "# =============================================================================",
        "",
    ];
    const sections = [];
    for (const { name, source } of contents) {
        sections.push(`# --- ${name} ---`, source.trim(), "");
    }
    // Deduplicate lines while preserving section headers and comments
    const seen = new Set();
    const deduped = [];
    const allLines = [...header, ...sections];
    for (const line of allLines) {
        const trimmed = line.trim();
        // Always keep empty lines, comments, and section headers
        if (trimmed === "" || trimmed.startsWith("#")) {
            deduped.push(line);
            continue;
        }
        if (!seen.has(trimmed)) {
            seen.add(trimmed);
            deduped.push(line);
        }
    }
    return deduped.join("\n") + "\n";
}
// ── CLI ─────────────────────────────────────────────────────────────
const program = new commander_1.Command();
program
    .name("gitignore-gen")
    .description("Generate .gitignore files from GitHub's official templates")
    .version("1.0.0")
    .argument("[templates...]", "Template names (e.g. node python react)")
    .option("-l, --list", "List all available templates")
    .option("-i, --init", "Auto-detect project type and write .gitignore")
    .option("-o, --output <path>", "Output file path (default: .gitignore)")
    .option("-w, --write", "Write to .gitignore instead of stdout")
    .option("--append", "Append to existing .gitignore instead of overwriting")
    .option("--no-cache", "Bypass local cache")
    .action(async (templates, opts) => {
    try {
        // --list
        if (opts.list) {
            const list = await fetchTemplateList();
            console.log(chalk_1.default.bold.cyan("\nAvailable .gitignore templates:\n"));
            const cols = 4;
            const maxLen = Math.max(...list.map((t) => t.length)) + 2;
            for (let i = 0; i < list.length; i += cols) {
                const row = list
                    .slice(i, i + cols)
                    .map((t) => t.padEnd(maxLen))
                    .join("");
                console.log("  " + row);
            }
            console.log(chalk_1.default.gray(`\n  Total: ${list.length} templates\n`));
            return;
        }
        // --init (auto-detect)
        if (opts.init) {
            const dir = process.cwd();
            const detected = detectProjectTypes(dir);
            if (detected.length === 0) {
                console.error(chalk_1.default.yellow("Could not auto-detect project type. Please specify templates manually."));
                process.exit(1);
            }
            console.error(chalk_1.default.cyan(`Detected: ${detected.join(", ")}`));
            templates = detected;
            opts.write = true; // --init implies writing
        }
        if (!templates || templates.length === 0) {
            program.help();
            return;
        }
        // Clear cache if requested
        if (opts.cache === false) {
            if (fs.existsSync(CACHE_DIR)) {
                fs.rmSync(CACHE_DIR, { recursive: true });
            }
        }
        // Resolve template names
        const resolved = await resolveNames(templates);
        if (resolved.length === 0) {
            console.error(chalk_1.default.red("No valid templates found."));
            process.exit(1);
        }
        // Fetch all templates
        console.error(chalk_1.default.cyan(`Fetching templates: ${resolved.join(", ")}...`));
        const contents = [];
        for (const name of resolved) {
            try {
                const source = await fetchTemplate(name);
                contents.push({ name, source });
                console.error(chalk_1.default.green(`  ✓ ${name}`));
            }
            catch (err) {
                console.error(chalk_1.default.red(`  ✗ Failed to fetch "${name}": ${err.message}`));
            }
        }
        if (contents.length === 0) {
            console.error(chalk_1.default.red("No templates fetched successfully."));
            process.exit(1);
        }
        const result = mergeTemplates(contents);
        // Output
        const outputPath = opts.output || ".gitignore";
        if (opts.write || opts.output || opts.init) {
            if (opts.append && fs.existsSync(outputPath)) {
                const existing = fs.readFileSync(outputPath, "utf-8");
                fs.writeFileSync(outputPath, existing + "\n" + result, "utf-8");
                console.error(chalk_1.default.green(`\n✓ Appended to ${outputPath}`));
            }
            else {
                fs.writeFileSync(outputPath, result, "utf-8");
                console.error(chalk_1.default.green(`\n✓ Written to ${outputPath}`));
            }
        }
        else {
            process.stdout.write(result);
        }
    }
    catch (err) {
        console.error(chalk_1.default.red(`Error: ${err.message}`));
        process.exit(1);
    }
});
program.parse();
//# sourceMappingURL=index.js.map