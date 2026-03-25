"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.stats = stats;
const utils_1 = require("../utils");
function stats() {
    (0, utils_1.header)('Docker Resource Usage (live)');
    console.log((0, utils_1.color)(utils_1.c.dim, '  Press Ctrl+C to exit'));
    console.log();
    const child = (0, utils_1.dockerSpawn)(['stats', '--format', 'table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.MemPerc}}\t{{.NetIO}}\t{{.BlockIO}}\t{{.PIDs}}'], { stdio: 'inherit' });
    child.on('close', (code) => {
        process.exit(code || 0);
    });
    // Forward SIGINT to child
    process.on('SIGINT', () => {
        child.kill('SIGINT');
    });
}
//# sourceMappingURL=stats.js.map