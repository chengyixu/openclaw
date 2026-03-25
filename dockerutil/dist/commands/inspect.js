"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.inspect = inspect;
const utils_1 = require("../utils");
function inspect(args) {
    const container = args[0];
    if (!container) {
        console.error((0, utils_1.color)(utils_1.c.red, 'Usage: dockerutil inspect <container>'));
        process.exit(1);
    }
    const raw = (0, utils_1.dockerExec)(`inspect ${container}`);
    const data = JSON.parse(raw);
    const info = data[0];
    (0, utils_1.header)(`Container: ${info.Name.replace(/^\//, '')}`);
    // Status
    const statusColor = info.State.Running ? utils_1.c.green : utils_1.c.red;
    const statusIcon = info.State.Running ? 'RUNNING' : `STOPPED (exit ${info.State.ExitCode})`;
    console.log(`  ${(0, utils_1.bold)('Status:')}      ${(0, utils_1.color)(statusColor, statusIcon)}`);
    console.log(`  ${(0, utils_1.bold)('ID:')}          ${(0, utils_1.dim)(info.Id.substring(0, 12))}`);
    console.log(`  ${(0, utils_1.bold)('Image:')}       ${(0, utils_1.color)(utils_1.c.cyan, info.Config.Image)}`);
    console.log(`  ${(0, utils_1.bold)('Created:')}     ${new Date(info.Created).toLocaleString()}`);
    console.log(`  ${(0, utils_1.bold)('Started:')}     ${new Date(info.State.StartedAt).toLocaleString()}`);
    if (info.Config.Cmd) {
        console.log(`  ${(0, utils_1.bold)('Command:')}     ${(0, utils_1.color)(utils_1.c.yellow, info.Config.Cmd.join(' '))}`);
    }
    if (info.Config.Entrypoint) {
        console.log(`  ${(0, utils_1.bold)('Entrypoint:')}  ${info.Config.Entrypoint.join(' ')}`);
    }
    if (info.Config.WorkingDir) {
        console.log(`  ${(0, utils_1.bold)('WorkDir:')}     ${info.Config.WorkingDir}`);
    }
    if (info.State.Pid) {
        console.log(`  ${(0, utils_1.bold)('PID:')}         ${info.State.Pid}`);
    }
    // Restart policy
    if (info.HostConfig.RestartPolicy.Name !== 'no') {
        console.log(`  ${(0, utils_1.bold)('Restart:')}     ${info.HostConfig.RestartPolicy.Name}`);
    }
    // Resource limits
    if (info.HostConfig.Memory > 0) {
        const memMB = Math.round(info.HostConfig.Memory / 1024 / 1024);
        console.log(`  ${(0, utils_1.bold)('Memory:')}      ${memMB} MB`);
    }
    // Network
    console.log();
    console.log((0, utils_1.color)(utils_1.c.bold + utils_1.c.blue, '  --- Network ---'));
    if (info.NetworkSettings.IPAddress) {
        console.log(`  ${(0, utils_1.bold)('IP:')}          ${info.NetworkSettings.IPAddress}`);
    }
    const networks = info.NetworkSettings.Networks;
    for (const [name, net] of Object.entries(networks)) {
        console.log(`  ${(0, utils_1.bold)(`Network:`)}     ${(0, utils_1.color)(utils_1.c.cyan, name)} (${net.IPAddress})`);
    }
    // Ports
    const ports = info.NetworkSettings.Ports;
    if (ports && Object.keys(ports).length > 0) {
        console.log();
        console.log((0, utils_1.color)(utils_1.c.bold + utils_1.c.blue, '  --- Ports ---'));
        for (const [containerPort, bindings] of Object.entries(ports)) {
            if (bindings && bindings.length > 0) {
                for (const b of bindings) {
                    console.log(`  ${(0, utils_1.color)(utils_1.c.green, `${b.HostIp || '0.0.0.0'}:${b.HostPort}`)} -> ${(0, utils_1.color)(utils_1.c.yellow, containerPort)}`);
                }
            }
            else {
                console.log(`  ${(0, utils_1.dim)('(not published)')} -> ${(0, utils_1.color)(utils_1.c.yellow, containerPort)}`);
            }
        }
    }
    // Mounts
    if (info.Mounts.length > 0) {
        console.log();
        console.log((0, utils_1.color)(utils_1.c.bold + utils_1.c.blue, '  --- Mounts ---'));
        for (const m of info.Mounts) {
            const rw = m.RW ? (0, utils_1.color)(utils_1.c.green, 'rw') : (0, utils_1.color)(utils_1.c.red, 'ro');
            console.log(`  ${(0, utils_1.dim)(`[${m.Type}]`)} ${m.Source || '(anonymous)'}`);
            console.log(`         -> ${(0, utils_1.color)(utils_1.c.cyan, m.Destination)} (${rw})`);
        }
    }
    // Environment variables (filtered)
    const env = info.Config.Env || [];
    const filteredEnv = env.filter(e => !e.startsWith('PATH=') && !e.startsWith('HOME=') && !e.startsWith('HOSTNAME='));
    if (filteredEnv.length > 0) {
        console.log();
        console.log((0, utils_1.color)(utils_1.c.bold + utils_1.c.blue, '  --- Environment ---'));
        for (const e of filteredEnv.slice(0, 20)) {
            const [key, ...val] = e.split('=');
            const value = val.join('=');
            // Mask potential secrets
            const isSensitive = /password|secret|key|token|auth/i.test(key);
            const displayVal = isSensitive ? '****' : value;
            console.log(`  ${(0, utils_1.color)(utils_1.c.yellow, key)}=${(0, utils_1.dim)(displayVal)}`);
        }
        if (filteredEnv.length > 20) {
            console.log((0, utils_1.dim)(`  ... and ${filteredEnv.length - 20} more`));
        }
    }
    // Labels
    const labels = info.Config.Labels || {};
    const labelKeys = Object.keys(labels);
    if (labelKeys.length > 0) {
        console.log();
        console.log((0, utils_1.color)(utils_1.c.bold + utils_1.c.blue, '  --- Labels ---'));
        for (const key of labelKeys.slice(0, 15)) {
            const val = labels[key].length > 60 ? labels[key].substring(0, 57) + '...' : labels[key];
            console.log(`  ${(0, utils_1.color)(utils_1.c.magenta, key)}=${(0, utils_1.dim)(val)}`);
        }
        if (labelKeys.length > 15) {
            console.log((0, utils_1.dim)(`  ... and ${labelKeys.length - 15} more`));
        }
    }
    console.log();
}
//# sourceMappingURL=inspect.js.map