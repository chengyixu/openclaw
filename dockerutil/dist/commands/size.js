"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.size = size;
const utils_1 = require("../utils");
function size() {
    (0, utils_1.header)('Docker Disk Usage');
    // Get docker system df output
    const raw = (0, utils_1.dockerExec)('system df');
    const lines = raw.split('\n').filter(Boolean);
    // Parse the table output
    const rows = [];
    for (let i = 1; i < lines.length; i++) {
        const parts = lines[i].split(/\s{2,}/).filter(Boolean);
        if (parts.length >= 4) {
            rows.push(parts);
        }
    }
    (0, utils_1.printTable)(['TYPE', 'TOTAL', 'ACTIVE', 'SIZE', 'RECLAIMABLE'], rows, [utils_1.c.white, utils_1.c.cyan, utils_1.c.green, utils_1.c.yellow, utils_1.c.magenta]);
    // Verbose breakdown
    console.log();
    console.log((0, utils_1.color)(utils_1.c.bold + utils_1.c.blue, '--- Images ---'));
    try {
        const images = (0, utils_1.dockerExec)('images --format "{{.Repository}}:{{.Tag}}\\t{{.Size}}\\t{{.ID}}"');
        if (images) {
            const imgRows = images.split('\n').filter(Boolean).map(line => {
                const [name, sz, id] = line.split('\t');
                return [name || '', sz || '', id?.substring(0, 12) || ''];
            });
            (0, utils_1.printTable)(['IMAGE', 'SIZE', 'ID'], imgRows, [utils_1.c.white, utils_1.c.yellow, utils_1.c.gray]);
        }
    }
    catch {
        // no images
    }
    console.log();
    console.log((0, utils_1.color)(utils_1.c.bold + utils_1.c.blue, '--- Volumes ---'));
    try {
        const vols = (0, utils_1.dockerExec)('system df -v 2>/dev/null');
        const volSection = vols.split('Local Volumes space usage:')[1];
        if (volSection) {
            const volLines = volSection.split('\n').filter(l => l.trim() && !l.startsWith('VOLUME NAME') && !l.startsWith('Build cache'));
            const volRows = volLines
                .filter(l => !l.startsWith('Build'))
                .map(line => {
                const parts = line.split(/\s{2,}/).filter(Boolean);
                if (parts.length >= 2) {
                    const name = parts[0].length > 30 ? parts[0].substring(0, 27) + '...' : parts[0];
                    return [name, parts[1] || '', parts[2] || '0'];
                }
                return null;
            })
                .filter((r) => r !== null);
            if (volRows.length > 0) {
                (0, utils_1.printTable)(['VOLUME', 'LINKS', 'SIZE'], volRows, [utils_1.c.white, utils_1.c.cyan, utils_1.c.yellow]);
            }
            else {
                console.log((0, utils_1.color)(utils_1.c.dim, '  No volumes'));
            }
        }
    }
    catch {
        console.log((0, utils_1.color)(utils_1.c.dim, '  No volume details available'));
    }
    console.log();
}
//# sourceMappingURL=size.js.map