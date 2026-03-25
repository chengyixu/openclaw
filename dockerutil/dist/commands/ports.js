"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ports = ports;
const utils_1 = require("../utils");
function ports() {
    (0, utils_1.header)('Docker Port Mappings');
    const raw = (0, utils_1.dockerExec)('ps --format "{{.ID}}\\t{{.Names}}\\t{{.Image}}\\t{{.Ports}}\\t{{.Status}}"');
    if (!raw) {
        console.log((0, utils_1.color)(utils_1.c.dim, '  No running containers'));
        console.log();
        return;
    }
    const lines = raw.split('\n').filter(Boolean);
    const rows = [];
    for (const line of lines) {
        const [id, name, image, portsStr, status] = line.split('\t');
        if (!portsStr || portsStr === '') {
            rows.push([
                name || id || '',
                image || '',
                (0, utils_1.color)(utils_1.c.dim, 'none'),
                '',
                status || '',
            ]);
            continue;
        }
        // Parse port mappings like "0.0.0.0:8080->80/tcp, 0.0.0.0:443->443/tcp"
        const portMappings = portsStr.split(',').map(p => p.trim());
        for (let i = 0; i < portMappings.length; i++) {
            const mapping = portMappings[i];
            const match = mapping.match(/(?:(\d+\.\d+\.\d+\.\d+|::):)?(\d+)->(\d+)\/(tcp|udp)/);
            let hostSide = '';
            let containerSide = '';
            if (match) {
                const host = match[1] || '0.0.0.0';
                const hostPort = match[2];
                const containerPort = match[3];
                const proto = match[4];
                hostSide = (0, utils_1.color)(utils_1.c.green, `${host}:${hostPort}`);
                containerSide = (0, utils_1.color)(utils_1.c.yellow, `${containerPort}/${proto}`);
            }
            else {
                // Might be just exposed but not published, e.g., "80/tcp"
                containerSide = (0, utils_1.color)(utils_1.c.dim, mapping);
            }
            rows.push([
                i === 0 ? (name || id || '') : '',
                i === 0 ? (image || '') : '',
                hostSide,
                containerSide,
                i === 0 ? (status || '') : '',
            ]);
        }
    }
    (0, utils_1.printTable)(['CONTAINER', 'IMAGE', 'HOST', 'CONTAINER PORT', 'STATUS'], rows);
    console.log();
}
//# sourceMappingURL=ports.js.map