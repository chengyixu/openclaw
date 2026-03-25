#!/usr/bin/env node
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const child_process_1 = require("child_process");
const os_1 = require("os");
// ── Helpers ────────────────────────────────────────────────────────────
const isMac = (0, os_1.platform)() === "darwin";
function run(cmd) {
    try {
        return (0, child_process_1.execSync)(cmd, { encoding: "utf-8", maxBuffer: 10 * 1024 * 1024 }).trim();
    }
    catch {
        return "";
    }
}
function formatTable(rows, header) {
    const all = [header, ...rows];
    const widths = header.map((_, i) => Math.max(...all.map((r) => String(r[i] ?? "").length)));
    const sep = widths.map((w) => "─".repeat(w + 2)).join("┼");
    const fmt = (row) => row.map((c, i) => ` ${String(c).padEnd(widths[i])} `).join("│");
    return [fmt(header), sep, ...rows.map(fmt)].join("\n");
}
function colorize(text, code) {
    if (!process.stdout.isTTY)
        return text;
    return `\x1b[${code}m${text}\x1b[0m`;
}
const bold = (s) => colorize(s, 1);
const red = (s) => colorize(s, 31);
const green = (s) => colorize(s, 32);
const yellow = (s) => colorize(s, 33);
const cyan = (s) => colorize(s, 36);
// ── Core Functions ─────────────────────────────────────────────────────
function getProcesses(count = 20) {
    let output;
    if (isMac) {
        output = run(`ps aux -r | head -${count + 1}`);
    }
    else {
        output = run(`ps aux --sort=-%cpu | head -${count + 1}`);
    }
    if (!output)
        return [];
    const lines = output.split("\n").slice(1); // skip header
    return lines
        .map((line) => {
        const parts = line.trim().split(/\s+/);
        if (parts.length < 11)
            return null;
        return {
            pid: parseInt(parts[1]),
            name: parts[10].split("/").pop() || parts[10],
            cpu: parseFloat(parts[2]),
            mem: parseFloat(parts[3]),
            command: parts.slice(10).join(" "),
        };
    })
        .filter(Boolean);
}
function findProcessByName(name) {
    const output = run(`ps aux`);
    if (!output)
        return [];
    return output
        .split("\n")
        .slice(1)
        .map((line) => {
        const parts = line.trim().split(/\s+/);
        if (parts.length < 11)
            return null;
        const command = parts.slice(10).join(" ");
        const procName = parts[10].split("/").pop() || parts[10];
        if (!procName.toLowerCase().includes(name.toLowerCase()) &&
            !command.toLowerCase().includes(name.toLowerCase()))
            return null;
        // skip the grep/ps process itself
        if (command.includes("ps aux"))
            return null;
        return {
            pid: parseInt(parts[1]),
            name: procName,
            cpu: parseFloat(parts[2]),
            mem: parseFloat(parts[3]),
            command,
        };
    })
        .filter(Boolean);
}
function getProcessOnPort(port) {
    let output;
    if (isMac) {
        output = run(`lsof -i :${port} -P -n 2>/dev/null`);
    }
    else {
        output = run(`ss -tlnp sport = :${port} 2>/dev/null || netstat -tlnp 2>/dev/null | grep :${port}`);
    }
    if (!output)
        return [];
    if (isMac) {
        const lines = output.split("\n").slice(1);
        return lines
            .map((line) => {
            const parts = line.trim().split(/\s+/);
            if (parts.length < 9)
                return null;
            return {
                name: parts[0],
                pid: parseInt(parts[1]),
                protocol: parts[7]?.includes("TCP") ? "TCP" : "UDP",
                port,
                state: parts[9] || "UNKNOWN",
            };
        })
            .filter(Boolean);
    }
    else {
        const lines = output.split("\n");
        return lines
            .map((line) => {
            const pidMatch = line.match(/pid=(\d+)/);
            const nameMatch = line.match(/users:\(\("([^"]+)"/);
            return {
                pid: pidMatch ? parseInt(pidMatch[1]) : 0,
                name: nameMatch ? nameMatch[1] : "unknown",
                port,
                protocol: "TCP",
                state: line.includes("LISTEN") ? "LISTEN" : "ESTABLISHED",
            };
        })
            .filter((p) => p.pid > 0);
    }
}
function killOnPort(port) {
    const procs = getProcessOnPort(port);
    if (procs.length === 0) {
        return { killed: false, pids: [], name: "" };
    }
    const pids = [...new Set(procs.map((p) => p.pid))];
    const name = procs[0].name;
    for (const pid of pids) {
        try {
            process.kill(pid, "SIGTERM");
        }
        catch {
            // try SIGKILL
            try {
                process.kill(pid, "SIGKILL");
            }
            catch {
                // already dead or no permission
            }
        }
    }
    return { killed: true, pids, name };
}
function getSystemStats() {
    if (isMac) {
        const vmStat = run("vm_stat");
        const pageSize = 16384; // Apple Silicon default
        const free = parseInt(vmStat.match(/Pages free:\s+(\d+)/)?.[1] || "0") * pageSize;
        const active = parseInt(vmStat.match(/Pages active:\s+(\d+)/)?.[1] || "0") * pageSize;
        const inactive = parseInt(vmStat.match(/Pages inactive:\s+(\d+)/)?.[1] || "0") * pageSize;
        const wired = parseInt(vmStat.match(/Pages wired down:\s+(\d+)/)?.[1] || "0") * pageSize;
        const speculative = parseInt(vmStat.match(/Pages speculative:\s+(\d+)/)?.[1] || "0") * pageSize;
        const total = free + active + inactive + wired + speculative;
        const used = active + wired;
        const cpuLine = run("top -l 1 -n 0 2>/dev/null | grep 'CPU usage'");
        const cpuMatch = cpuLine.match(/([\d.]+)% user.*?([\d.]+)% sys/);
        const cpuUsage = cpuMatch ? parseFloat(cpuMatch[1]) + parseFloat(cpuMatch[2]) : 0;
        return {
            cpuUsage,
            memUsed: Math.round(used / 1024 / 1024 / 1024 * 100) / 100,
            memTotal: Math.round(total / 1024 / 1024 / 1024 * 100) / 100,
            memPercent: Math.round((used / total) * 10000) / 100,
        };
    }
    else {
        const memInfo = run("free -b");
        const memLine = memInfo.split("\n").find((l) => l.startsWith("Mem:"));
        const memParts = memLine?.trim().split(/\s+/) || [];
        const total = parseInt(memParts[1] || "0");
        const used = parseInt(memParts[2] || "0");
        const cpuLine = run("top -bn1 | grep 'Cpu(s)'");
        const cpuMatch = cpuLine.match(/([\d.]+)\s*us/);
        const cpuUsage = cpuMatch ? parseFloat(cpuMatch[1]) : 0;
        return {
            cpuUsage,
            memUsed: Math.round(used / 1024 / 1024 / 1024 * 100) / 100,
            memTotal: Math.round(total / 1024 / 1024 / 1024 * 100) / 100,
            memPercent: total > 0 ? Math.round((used / total) * 10000) / 100 : 0,
        };
    }
}
// ── Commands ───────────────────────────────────────────────────────────
function cmdList(jsonMode, count) {
    const procs = getProcesses(count);
    const stats = getSystemStats();
    if (jsonMode) {
        console.log(JSON.stringify({ system: stats, processes: procs }, null, 2));
        return;
    }
    console.log();
    console.log(bold("  System Overview"));
    console.log(`  CPU: ${stats.cpuUsage > 80 ? red(stats.cpuUsage + "%") : stats.cpuUsage > 50 ? yellow(stats.cpuUsage + "%") : green(stats.cpuUsage + "%")}  Memory: ${stats.memUsed}GB / ${stats.memTotal}GB (${stats.memPercent > 80 ? red(stats.memPercent + "%") : stats.memPercent > 50 ? yellow(stats.memPercent + "%") : green(stats.memPercent + "%")})`);
    console.log();
    console.log(bold("  Top Processes"));
    const rows = procs.map((p) => [
        String(p.pid),
        p.name.substring(0, 25),
        (p.cpu > 50 ? red : p.cpu > 20 ? yellow : green)(p.cpu.toFixed(1) + "%"),
        (p.mem > 10 ? red : p.mem > 5 ? yellow : green)(p.mem.toFixed(1) + "%"),
        p.command.substring(0, 60),
    ]);
    console.log(formatTable(rows, ["PID", "NAME", "CPU", "MEM", "COMMAND"]));
    console.log();
}
function cmdWatch(name, jsonMode, interval) {
    console.log(bold(`  Watching processes matching: ${cyan(name)}`));
    console.log(`  Refresh: ${interval}s | Press Ctrl+C to stop\n`);
    const tick = () => {
        const procs = findProcessByName(name);
        if (jsonMode) {
            console.log(JSON.stringify({ timestamp: new Date().toISOString(), processes: procs }));
            return;
        }
        // Clear screen
        process.stdout.write("\x1b[2J\x1b[H");
        console.log(bold(`  Watching: ${cyan(name)}`) + `  |  ${new Date().toLocaleTimeString()}  |  ${procs.length} process(es)\n`);
        if (procs.length === 0) {
            console.log(yellow("  No matching processes found."));
            return;
        }
        const rows = procs.map((p) => [
            String(p.pid),
            p.name.substring(0, 25),
            (p.cpu > 50 ? red : p.cpu > 20 ? yellow : green)(p.cpu.toFixed(1) + "%"),
            (p.mem > 10 ? red : p.mem > 5 ? yellow : green)(p.mem.toFixed(1) + "%"),
            p.command.substring(0, 60),
        ]);
        console.log(formatTable(rows, ["PID", "NAME", "CPU", "MEM", "COMMAND"]));
    };
    tick();
    setInterval(tick, interval * 1000);
}
function cmdPort(port, jsonMode) {
    const procs = getProcessOnPort(port);
    if (jsonMode) {
        console.log(JSON.stringify({ port, processes: procs }, null, 2));
        return;
    }
    console.log();
    console.log(bold(`  Port ${cyan(String(port))}`));
    if (procs.length === 0) {
        console.log(yellow("  No process found on this port."));
        console.log();
        return;
    }
    const rows = procs.map((p) => [
        String(p.pid),
        p.name,
        p.protocol,
        String(p.port),
        p.state,
    ]);
    console.log(formatTable(rows, ["PID", "NAME", "PROTO", "PORT", "STATE"]));
    console.log();
}
function cmdKill(port, jsonMode) {
    const result = killOnPort(port);
    if (jsonMode) {
        console.log(JSON.stringify(result, null, 2));
        return;
    }
    console.log();
    if (result.killed) {
        console.log(green(`  Killed ${result.name} (PID ${result.pids.join(", ")}) on port ${port}`));
    }
    else {
        console.log(yellow(`  No process found on port ${port}`));
    }
    console.log();
}
function cmdAlert(cpuThreshold, memThreshold, interval, jsonMode) {
    console.log(bold("  Process Alert Monitor"));
    console.log(`  CPU threshold: ${cpuThreshold}%  |  Memory threshold: ${memThreshold}%`);
    console.log(`  Check interval: ${interval}s  |  Press Ctrl+C to stop\n`);
    const check = () => {
        const procs = getProcesses(50);
        const alerts = [];
        for (const p of procs) {
            if (p.cpu > cpuThreshold || p.mem > memThreshold) {
                alerts.push(p);
            }
        }
        if (alerts.length === 0)
            return;
        const now = new Date().toLocaleTimeString();
        if (jsonMode) {
            console.log(JSON.stringify({ timestamp: new Date().toISOString(), alerts }));
            return;
        }
        for (const a of alerts) {
            const reasons = [];
            if (a.cpu > cpuThreshold)
                reasons.push(`CPU ${red(a.cpu.toFixed(1) + "%")}`);
            if (a.mem > memThreshold)
                reasons.push(`MEM ${red(a.mem.toFixed(1) + "%")}`);
            console.log(`  ${yellow("⚠")} [${now}] ${bold(a.name)} (PID ${a.pid}) — ${reasons.join(", ")}`);
        }
    };
    check();
    setInterval(check, interval * 1000);
}
// ── CLI Parser ─────────────────────────────────────────────────────────
function parseArgs(argv) {
    const args = argv.slice(2);
    const command = args[0] || "list";
    const positional = [];
    const flags = {};
    for (let i = 1; i < args.length; i++) {
        const arg = args[i];
        if (arg.startsWith("--")) {
            const key = arg.slice(2);
            const next = args[i + 1];
            if (next && !next.startsWith("--")) {
                flags[key] = next;
                i++;
            }
            else {
                flags[key] = true;
            }
        }
        else {
            positional.push(arg);
        }
    }
    return { command, positional, flags };
}
function showHelp() {
    console.log(`
${bold("procmon")} — Process Monitor CLI

${bold("USAGE")}
  procmon <command> [options]

${bold("COMMANDS")}
  ${cyan("list")}                    Show top processes by CPU/memory
  ${cyan("watch")} <name>            Monitor a specific process (e.g. node, python)
  ${cyan("port")} <port>             Show which process uses a port
  ${cyan("kill")} <port>             Kill the process on a port
  ${cyan("alert")}                   Alert when thresholds exceeded

${bold("OPTIONS")}
  --json                  Output as JSON
  --count <n>             Number of processes to show (default: 20)
  --cpu <n>               CPU threshold for alerts (default: 80)
  --mem <n>               Memory threshold for alerts (default: 80)
  --interval <n>          Refresh interval in seconds (default: 2)

${bold("EXAMPLES")}
  procmon list --count 10
  procmon watch node
  procmon port 3000
  procmon kill 8080
  procmon alert --cpu 80 --mem 90
  procmon list --json
`);
}
// ── Main ───────────────────────────────────────────────────────────────
function main() {
    const { command, positional, flags } = parseArgs(process.argv);
    const jsonMode = !!flags.json;
    switch (command) {
        case "list":
        case "ls": {
            const count = parseInt(String(flags.count || "20"));
            cmdList(jsonMode, count);
            break;
        }
        case "watch":
        case "w": {
            const name = positional[0];
            if (!name) {
                console.error(red("  Error: specify a process name. Example: procmon watch node"));
                process.exit(1);
            }
            const interval = parseInt(String(flags.interval || "2"));
            cmdWatch(name, jsonMode, interval);
            break;
        }
        case "port":
        case "p": {
            const port = parseInt(positional[0]);
            if (isNaN(port)) {
                console.error(red("  Error: specify a port number. Example: procmon port 3000"));
                process.exit(1);
            }
            cmdPort(port, jsonMode);
            break;
        }
        case "kill":
        case "k": {
            const port = parseInt(positional[0]);
            if (isNaN(port)) {
                console.error(red("  Error: specify a port number. Example: procmon kill 3000"));
                process.exit(1);
            }
            cmdKill(port, jsonMode);
            break;
        }
        case "alert":
        case "a": {
            const cpuThreshold = parseInt(String(flags.cpu || "80"));
            const memThreshold = parseInt(String(flags.mem || "80"));
            const interval = parseInt(String(flags.interval || "5"));
            cmdAlert(cpuThreshold, memThreshold, interval, jsonMode);
            break;
        }
        case "help":
        case "--help":
        case "-h":
            showHelp();
            break;
        case "version":
        case "--version":
        case "-v":
            console.log("procmon-cli v1.0.0");
            break;
        default:
            console.error(red(`  Unknown command: ${command}`));
            showHelp();
            process.exit(1);
    }
}
main();
//# sourceMappingURL=index.js.map