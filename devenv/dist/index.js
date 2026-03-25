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
Object.defineProperty(exports, "__esModule", { value: true });
const child_process_1 = require("child_process");
const os = __importStar(require("os"));
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
// ── Helpers ──────────────────────────────────────────────────────────────────
function run(cmd) {
    try {
        return (0, child_process_1.execSync)(cmd, { encoding: "utf8", timeout: 10000, stdio: ["pipe", "pipe", "pipe"] }).trim();
    }
    catch {
        return "";
    }
}
function which(bin) {
    return run(`which ${bin}`);
}
function ver(bin, flag = "--version") {
    const raw = run(`${bin} ${flag} 2>/dev/null`);
    // Extract version-like pattern
    const m = raw.match(/(\d+\.\d+[\.\d]*[\-\w]*)/);
    return m ? m[1] : raw || "not installed";
}
function collectOS() {
    const platform = os.platform();
    const release = os.release();
    let distro = "";
    if (platform === "linux") {
        distro = run("cat /etc/os-release 2>/dev/null | head -1")?.replace(/^NAME=/, "").replace(/"/g, "") || "";
    }
    else if (platform === "darwin") {
        distro = run("sw_vers -productName") + " " + run("sw_vers -productVersion");
    }
    else if (platform === "win32") {
        distro = run("ver");
    }
    return {
        Platform: platform,
        Release: release,
        Distro: distro || undefined,
        Arch: os.arch(),
        Hostname: os.hostname(),
        Uptime: formatUptime(os.uptime()),
    };
}
function formatUptime(seconds) {
    const d = Math.floor(seconds / 86400);
    const h = Math.floor((seconds % 86400) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const parts = [];
    if (d)
        parts.push(`${d}d`);
    if (h)
        parts.push(`${h}h`);
    parts.push(`${m}m`);
    return parts.join(" ");
}
function collectHardware() {
    const cpus = os.cpus();
    const totalMem = (os.totalmem() / 1073741824).toFixed(1);
    const freeMem = (os.freemem() / 1073741824).toFixed(1);
    return {
        CPU: cpus.length > 0 ? `${cpus[0].model} (${cpus.length} cores)` : "unknown",
        "Memory (Total)": `${totalMem} GB`,
        "Memory (Free)": `${freeMem} GB`,
    };
}
function collectNode() {
    return {
        Node: ver("node"),
        npm: ver("npm"),
        npx: ver("npx"),
        yarn: ver("yarn"),
        pnpm: ver("pnpm"),
        bun: ver("bun"),
        nvm: run("nvm --version 2>/dev/null") || run("bash -c 'source ~/.nvm/nvm.sh 2>/dev/null && nvm --version'") || "not installed",
        "Node Path": which("node") || undefined,
    };
}
function collectNpm() {
    return {
        npm: ver("npm"),
        "Global Prefix": run("npm config get prefix"),
        Registry: run("npm config get registry"),
        "Cache Dir": run("npm config get cache"),
    };
}
function collectGit() {
    return {
        Version: ver("git"),
        "User Name": run("git config --global user.name"),
        "User Email": run("git config --global user.email"),
        "Default Branch": run("git config --global init.defaultBranch") || "master",
        "Credential Helper": run("git config --global credential.helper") || undefined,
        "GPG Signing": run("git config --global commit.gpgsign") || "false",
        gh: ver("gh"),
    };
}
function collectShell() {
    return {
        Shell: process.env.SHELL || run("echo $SHELL") || "unknown",
        "Shell Version": run(`${process.env.SHELL || "bash"} --version 2>/dev/null | head -1`),
        Terminal: process.env.TERM_PROGRAM || process.env.TERMINAL_EMULATOR || "unknown",
        "Terminal Version": process.env.TERM_PROGRAM_VERSION || undefined,
        TERM: process.env.TERM || undefined,
        LANG: process.env.LANG || undefined,
    };
}
function collectIDE() {
    const result = {};
    // VS Code
    const codePath = which("code");
    if (codePath)
        result["VS Code"] = ver("code");
    // Cursor
    const cursorPath = which("cursor");
    if (cursorPath)
        result["Cursor"] = ver("cursor");
    // Vim
    const vimVer = run("vim --version 2>/dev/null | head -1");
    if (vimVer) {
        const m = vimVer.match(/Vi IMproved (\d+\.\d+)/);
        result["Vim"] = m ? m[1] : vimVer;
    }
    // Neovim
    if (which("nvim"))
        result["Neovim"] = ver("nvim");
    // Emacs
    if (which("emacs"))
        result["Emacs"] = ver("emacs");
    // Sublime Text
    if (which("subl"))
        result["Sublime Text"] = "installed";
    // IntelliJ / WebStorm (check common locations)
    if (which("idea"))
        result["IntelliJ IDEA"] = "installed";
    if (which("webstorm"))
        result["WebStorm"] = "installed";
    // Xcode
    const xcodeVer = run("xcodebuild -version 2>/dev/null | head -1");
    if (xcodeVer) {
        const m = xcodeVer.match(/Xcode (\S+)/);
        result["Xcode"] = m ? m[1] : xcodeVer;
    }
    if (Object.keys(result).length === 0)
        result["None detected"] = "";
    return result;
}
function collectBrowsers() {
    const result = {};
    const platform = os.platform();
    if (platform === "darwin") {
        const chrome = run("/Applications/Google\\ Chrome.app/Contents/MacOS/Google\\ Chrome --version 2>/dev/null");
        if (chrome)
            result["Chrome"] = chrome.replace("Google Chrome ", "");
        const firefox = run("/Applications/Firefox.app/Contents/MacOS/firefox --version 2>/dev/null");
        if (firefox)
            result["Firefox"] = firefox.replace("Mozilla Firefox ", "");
        const safari = run("defaults read /Applications/Safari.app/Contents/Info CFBundleShortVersionString 2>/dev/null");
        if (safari)
            result["Safari"] = safari;
        const edge = run("/Applications/Microsoft\\ Edge.app/Contents/MacOS/Microsoft\\ Edge --version 2>/dev/null");
        if (edge)
            result["Edge"] = edge.replace("Microsoft Edge ", "");
    }
    else if (platform === "linux") {
        if (which("google-chrome"))
            result["Chrome"] = ver("google-chrome");
        if (which("chromium-browser"))
            result["Chromium"] = ver("chromium-browser");
        if (which("firefox"))
            result["Firefox"] = ver("firefox");
    }
    if (Object.keys(result).length === 0)
        result["None detected"] = "";
    return result;
}
function collectDocker() {
    const dockerVer = ver("docker");
    if (dockerVer === "not installed")
        return { Docker: "not installed" };
    return {
        Docker: dockerVer,
        "Docker Compose": ver("docker", "compose version"),
        "Docker Desktop": run("docker version --format '{{.Server.Platform.Name}}' 2>/dev/null") || undefined,
    };
}
function collectPython() {
    const py3 = ver("python3");
    const py2 = ver("python");
    return {
        Python3: py3,
        Python: py2 !== py3 ? py2 : undefined,
        pip: ver("pip3") || ver("pip"),
        pipenv: ver("pipenv"),
        poetry: ver("poetry"),
        conda: ver("conda"),
    };
}
function collectRust() {
    return {
        rustc: ver("rustc"),
        cargo: ver("cargo"),
        rustup: ver("rustup"),
    };
}
function collectGo() {
    const goVer = run("go version 2>/dev/null");
    const m = goVer.match(/go(\d+\.\d+[\.\d]*)/);
    return {
        Go: m ? m[1] : (goVer || "not installed"),
        GOPATH: run("go env GOPATH 2>/dev/null") || undefined,
    };
}
function collectJava() {
    const javaVer = run("java -version 2>&1 | head -1");
    const m = javaVer.match(/"([^"]+)"/);
    return {
        Java: m ? m[1] : (javaVer || "not installed"),
        Maven: ver("mvn"),
        Gradle: ver("gradle"),
    };
}
function collectRuby() {
    return {
        Ruby: ver("ruby"),
        gem: ver("gem"),
        bundler: ver("bundler"),
    };
}
// ── Section map ──────────────────────────────────────────────────────────────
const SECTION_COLLECTORS = {
    os: collectOS,
    hardware: collectHardware,
    node: collectNode,
    npm: collectNpm,
    git: collectGit,
    shell: collectShell,
    ide: collectIDE,
    browsers: collectBrowsers,
    docker: collectDocker,
    python: collectPython,
    rust: collectRust,
    go: collectGo,
    java: collectJava,
    ruby: collectRuby,
};
const DEFAULT_SECTIONS = ["os", "hardware", "node", "npm", "git", "shell", "ide", "browsers", "docker"];
// ── Report Builder ───────────────────────────────────────────────────────────
function buildReport(sections) {
    const report = { timestamp: new Date().toISOString() };
    for (const sec of sections) {
        const collector = SECTION_COLLECTORS[sec];
        if (collector) {
            report[sec] = collector();
        }
    }
    return report;
}
// ── Formatters ───────────────────────────────────────────────────────────────
const COLORS = {
    reset: "\x1b[0m",
    bold: "\x1b[1m",
    dim: "\x1b[2m",
    cyan: "\x1b[36m",
    green: "\x1b[32m",
    yellow: "\x1b[33m",
    blue: "\x1b[34m",
    magenta: "\x1b[35m",
    white: "\x1b[37m",
};
function formatPlain(report) {
    const lines = [];
    lines.push(`${COLORS.bold}${COLORS.cyan}=== Development Environment Report ===${COLORS.reset}`);
    lines.push(`${COLORS.dim}Generated: ${report.timestamp}${COLORS.reset}`);
    lines.push("");
    for (const [key, value] of Object.entries(report)) {
        if (key === "timestamp")
            continue;
        if (typeof value !== "object" || value === null)
            continue;
        const section = value;
        lines.push(`${COLORS.bold}${COLORS.yellow}[${key.toUpperCase()}]${COLORS.reset}`);
        for (const [k, v] of Object.entries(section)) {
            if (v === undefined || v === "")
                continue;
            if (v === "not installed") {
                lines.push(`  ${COLORS.dim}${k}: ${v}${COLORS.reset}`);
            }
            else {
                lines.push(`  ${COLORS.green}${k}${COLORS.reset}: ${v}`);
            }
        }
        lines.push("");
    }
    return lines.join("\n");
}
function formatMarkdown(report) {
    const lines = [];
    lines.push("## Development Environment");
    lines.push("");
    lines.push(`> Generated: ${report.timestamp}`);
    lines.push("");
    for (const [key, value] of Object.entries(report)) {
        if (key === "timestamp")
            continue;
        if (typeof value !== "object" || value === null)
            continue;
        const section = value;
        lines.push(`### ${key.charAt(0).toUpperCase() + key.slice(1)}`);
        lines.push("");
        lines.push("| Item | Value |");
        lines.push("|------|-------|");
        for (const [k, v] of Object.entries(section)) {
            if (v === undefined)
                continue;
            lines.push(`| ${k} | \`${v || "—"}\` |`);
        }
        lines.push("");
    }
    return lines.join("\n");
}
function formatJSON(report) {
    // Strip undefined values
    const clean = JSON.parse(JSON.stringify(report));
    return JSON.stringify(clean, null, 2);
}
// ── Compare ──────────────────────────────────────────────────────────────────
function compareSnapshots(currentReport, savedPath) {
    if (!fs.existsSync(savedPath)) {
        return `Error: File not found: ${savedPath}`;
    }
    let saved;
    try {
        saved = JSON.parse(fs.readFileSync(savedPath, "utf8"));
    }
    catch {
        return `Error: Could not parse JSON from ${savedPath}`;
    }
    const lines = [];
    lines.push(`${COLORS.bold}${COLORS.cyan}=== Environment Diff ===${COLORS.reset}`);
    lines.push(`${COLORS.dim}Saved:   ${saved.timestamp}${COLORS.reset}`);
    lines.push(`${COLORS.dim}Current: ${currentReport.timestamp}${COLORS.reset}`);
    lines.push("");
    let hasDiff = false;
    for (const [sectionKey, currentSection] of Object.entries(currentReport)) {
        if (sectionKey === "timestamp")
            continue;
        if (typeof currentSection !== "object" || currentSection === null)
            continue;
        const savedSection = saved[sectionKey];
        if (!savedSection) {
            lines.push(`${COLORS.green}+ [${sectionKey.toUpperCase()}] (new section)${COLORS.reset}`);
            hasDiff = true;
            continue;
        }
        const diffs = [];
        for (const [k, v] of Object.entries(currentSection)) {
            if (v === undefined)
                continue;
            const oldVal = savedSection[k];
            if (oldVal === undefined) {
                diffs.push(`  ${COLORS.green}+ ${k}: ${v}${COLORS.reset}`);
            }
            else if (oldVal !== v) {
                diffs.push(`  ${COLORS.yellow}~ ${k}: ${oldVal} -> ${v}${COLORS.reset}`);
            }
        }
        for (const [k, v] of Object.entries(savedSection)) {
            if (v === undefined)
                continue;
            if (currentSection[k] === undefined) {
                diffs.push(`  ${COLORS.magenta}- ${k}: ${v}${COLORS.reset}`);
            }
        }
        if (diffs.length > 0) {
            lines.push(`${COLORS.bold}[${sectionKey.toUpperCase()}]${COLORS.reset}`);
            lines.push(...diffs);
            lines.push("");
            hasDiff = true;
        }
    }
    // Check for removed sections
    for (const sectionKey of Object.keys(saved)) {
        if (sectionKey === "timestamp")
            continue;
        if (typeof saved[sectionKey] !== "object")
            continue;
        if (!currentReport[sectionKey]) {
            lines.push(`${COLORS.magenta}- [${sectionKey.toUpperCase()}] (removed section)${COLORS.reset}`);
            hasDiff = true;
        }
    }
    if (!hasDiff) {
        lines.push(`${COLORS.green}No differences found.${COLORS.reset}`);
    }
    return lines.join("\n");
}
function parseVersion(vStr) {
    return vStr.replace(/^[v=]+/, "").split(".").map(Number).filter(n => !isNaN(n));
}
function satisfiesVersion(actual, required) {
    if (!required || !actual || actual === "not installed")
        return false;
    const match = required.match(/^([><=!]+)?\s*([\d.]+)/);
    if (!match)
        return false;
    const op = match[1] || ">=";
    const reqVer = parseVersion(match[2]);
    const actVer = parseVersion(actual);
    // Pad arrays
    while (actVer.length < reqVer.length)
        actVer.push(0);
    while (reqVer.length < actVer.length)
        reqVer.push(0);
    let cmp = 0;
    for (let i = 0; i < actVer.length; i++) {
        if (actVer[i] > reqVer[i]) {
            cmp = 1;
            break;
        }
        if (actVer[i] < reqVer[i]) {
            cmp = -1;
            break;
        }
    }
    switch (op) {
        case ">=": return cmp >= 0;
        case ">": return cmp > 0;
        case "<=": return cmp <= 0;
        case "<": return cmp < 0;
        case "=":
        case "==": return cmp === 0;
        case "!=": return cmp !== 0;
        default: return cmp >= 0;
    }
}
function checkRequirements(rcPath) {
    if (!fs.existsSync(rcPath)) {
        return `Error: File not found: ${rcPath}`;
    }
    let specs;
    try {
        specs = JSON.parse(fs.readFileSync(rcPath, "utf8"));
    }
    catch {
        return `Error: Could not parse JSON from ${rcPath}`;
    }
    const lines = [];
    lines.push(`${COLORS.bold}${COLORS.cyan}=== Requirement Check ===${COLORS.reset}`);
    lines.push(`${COLORS.dim}Config: ${rcPath}${COLORS.reset}`);
    lines.push("");
    let allPass = true;
    for (const [tool, required] of Object.entries(specs)) {
        const actual = ver(tool);
        const passes = satisfiesVersion(actual, required);
        if (passes) {
            lines.push(`  ${COLORS.green}PASS${COLORS.reset}  ${tool}: ${actual} (requires ${required})`);
        }
        else {
            lines.push(`  ${COLORS.yellow}FAIL${COLORS.reset}  ${tool}: ${actual || "not installed"} (requires ${required})`);
            allPass = false;
        }
    }
    lines.push("");
    if (allPass) {
        lines.push(`${COLORS.green}All requirements satisfied.${COLORS.reset}`);
    }
    else {
        lines.push(`${COLORS.yellow}Some requirements not met.${COLORS.reset}`);
    }
    return lines.join("\n");
}
// ── Clipboard ────────────────────────────────────────────────────────────────
function copyToClipboard(text) {
    const platform = os.platform();
    try {
        if (platform === "darwin") {
            (0, child_process_1.execSync)("pbcopy", { input: text });
            return true;
        }
        else if (platform === "linux") {
            try {
                (0, child_process_1.execSync)("xclip -selection clipboard", { input: text });
                return true;
            }
            catch {
                (0, child_process_1.execSync)("xsel --clipboard --input", { input: text });
                return true;
            }
        }
        else if (platform === "win32") {
            (0, child_process_1.execSync)("clip", { input: text });
            return true;
        }
    }
    catch {
        return false;
    }
    return false;
}
// ── CLI ──────────────────────────────────────────────────────────────────────
function printHelp() {
    console.log(`
${COLORS.bold}devenv${COLORS.reset} — Print development environment info for bug reports

${COLORS.bold}USAGE${COLORS.reset}
  devenv                       Full environment report
  devenv <section>             Specific section (node, git, docker, etc.)
  devenv --markdown            Output as GitHub-flavored Markdown
  devenv --json                Output as JSON
  devenv --clipboard           Copy report to clipboard
  devenv save                  Output JSON snapshot (pipe to file)
  devenv compare <file.json>   Diff current env against saved snapshot
  devenv check <.devenvrc>     Verify against project requirements

${COLORS.bold}SECTIONS${COLORS.reset}
  os, hardware, node, npm, git, shell, ide, browsers,
  docker, python, rust, go, java, ruby

${COLORS.bold}FLAGS${COLORS.reset}
  --markdown, -m     Markdown table output
  --json, -j         JSON output
  --clipboard, -c    Copy to clipboard (plain text)
  --all, -a          Include all sections
  --help, -h         Show this help
  --version, -v      Show version

${COLORS.bold}EXAMPLES${COLORS.reset}
  devenv                        # Full default report
  devenv node                   # Just Node.js info
  devenv --markdown             # For GitHub issues
  devenv --clipboard            # Copy to clipboard
  devenv save > env.json        # Save snapshot
  devenv compare env.json       # Compare to snapshot
  devenv check .devenvrc        # Check requirements
`);
}
function main() {
    const args = process.argv.slice(2);
    // Flags
    const hasFlag = (flags) => args.some(a => flags.includes(a));
    const markdown = hasFlag(["--markdown", "-m"]);
    const json = hasFlag(["--json", "-j"]);
    const clipboard = hasFlag(["--clipboard", "-c"]);
    const all = hasFlag(["--all", "-a"]);
    const help = hasFlag(["--help", "-h"]);
    const version = hasFlag(["--version", "-v"]);
    if (help) {
        printHelp();
        return;
    }
    if (version) {
        const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8"));
        console.log(`devenv-info-cli v${pkg.version}`);
        return;
    }
    // Non-flag arguments
    const positional = args.filter(a => !a.startsWith("-"));
    // Command: save
    if (positional[0] === "save") {
        const sections = all ? Object.keys(SECTION_COLLECTORS) : DEFAULT_SECTIONS;
        const report = buildReport(sections);
        console.log(formatJSON(report));
        return;
    }
    // Command: compare
    if (positional[0] === "compare") {
        if (!positional[1]) {
            console.error("Usage: devenv compare <saved.json>");
            process.exit(1);
        }
        const sections = all ? Object.keys(SECTION_COLLECTORS) : DEFAULT_SECTIONS;
        const current = buildReport(sections);
        console.log(compareSnapshots(current, positional[1]));
        return;
    }
    // Command: check
    if (positional[0] === "check") {
        if (!positional[1]) {
            console.error("Usage: devenv check <.devenvrc>");
            process.exit(1);
        }
        console.log(checkRequirements(positional[1]));
        return;
    }
    // Determine sections
    let sections;
    if (positional.length > 0) {
        // Specific sections requested
        sections = positional.filter(s => SECTION_COLLECTORS[s]);
        if (sections.length === 0) {
            console.error(`Unknown section: ${positional[0]}`);
            console.error(`Available: ${Object.keys(SECTION_COLLECTORS).join(", ")}`);
            process.exit(1);
        }
    }
    else if (all) {
        sections = Object.keys(SECTION_COLLECTORS);
    }
    else {
        sections = DEFAULT_SECTIONS;
    }
    const report = buildReport(sections);
    // Format output
    let output;
    if (json) {
        output = formatJSON(report);
    }
    else if (markdown) {
        output = formatMarkdown(report);
    }
    else {
        output = formatPlain(report);
    }
    if (clipboard) {
        // For clipboard, use plain text without ANSI colors
        const plainOutput = markdown ? formatMarkdown(report) : formatJSON(report);
        if (copyToClipboard(plainOutput)) {
            console.log(`${COLORS.green}Copied to clipboard!${COLORS.reset}`);
            // Also print to stdout
            console.log(output);
        }
        else {
            console.error("Failed to copy to clipboard. Printing output instead:");
            console.log(output);
        }
    }
    else {
        console.log(output);
    }
}
main();
//# sourceMappingURL=index.js.map