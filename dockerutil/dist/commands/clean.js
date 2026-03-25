"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.clean = clean;
const utils_1 = require("../utils");
function clean() {
    (0, utils_1.header)('Docker Cleanup');
    // 1. Remove stopped containers
    try {
        const stopped = (0, utils_1.dockerExec)('ps -a -q --filter "status=exited" --filter "status=dead"');
        if (stopped) {
            const ids = stopped.split('\n').filter(Boolean);
            console.log((0, utils_1.color)(utils_1.c.yellow, `  Removing ${ids.length} stopped container(s)...`));
            (0, utils_1.dockerExec)(`rm ${ids.join(' ')}`);
            (0, utils_1.success)(`Removed ${ids.length} stopped container(s)`);
        }
        else {
            (0, utils_1.success)('No stopped containers to remove');
        }
    }
    catch {
        (0, utils_1.success)('No stopped containers to remove');
    }
    // 2. Remove dangling images
    try {
        const dangling = (0, utils_1.dockerExec)('images -q --filter "dangling=true"');
        if (dangling) {
            const ids = dangling.split('\n').filter(Boolean);
            console.log((0, utils_1.color)(utils_1.c.yellow, `  Removing ${ids.length} dangling image(s)...`));
            try {
                (0, utils_1.dockerExec)(`rmi ${ids.join(' ')}`);
                (0, utils_1.success)(`Removed ${ids.length} dangling image(s)`);
            }
            catch {
                (0, utils_1.warn)('Some dangling images could not be removed (may be in use)');
            }
        }
        else {
            (0, utils_1.success)('No dangling images to remove');
        }
    }
    catch {
        (0, utils_1.success)('No dangling images to remove');
    }
    // 3. Remove unused volumes
    try {
        const volumes = (0, utils_1.dockerExec)('volume ls -q --filter "dangling=true"');
        if (volumes) {
            const ids = volumes.split('\n').filter(Boolean);
            console.log((0, utils_1.color)(utils_1.c.yellow, `  Removing ${ids.length} unused volume(s)...`));
            (0, utils_1.dockerExec)(`volume rm ${ids.join(' ')}`);
            (0, utils_1.success)(`Removed ${ids.length} unused volume(s)`);
        }
        else {
            (0, utils_1.success)('No unused volumes to remove');
        }
    }
    catch {
        (0, utils_1.success)('No unused volumes to remove');
    }
    // 4. Remove build cache
    try {
        const cacheOutput = (0, utils_1.dockerExec)('builder prune -f 2>&1');
        if (cacheOutput) {
            (0, utils_1.success)('Build cache pruned');
        }
    }
    catch {
        // builder prune not available on older Docker versions
    }
    // 5. Remove unused networks (except defaults)
    try {
        const networks = (0, utils_1.dockerExec)('network ls --filter "type=custom" -q');
        if (networks) {
            const ids = networks.split('\n').filter(Boolean);
            let removed = 0;
            for (const id of ids) {
                try {
                    (0, utils_1.dockerExec)(`network rm ${id}`);
                    removed++;
                }
                catch {
                    // network in use, skip
                }
            }
            if (removed > 0) {
                (0, utils_1.success)(`Removed ${removed} unused network(s)`);
            }
            else {
                (0, utils_1.success)('No unused networks to remove');
            }
        }
    }
    catch {
        // ignore
    }
    console.log();
    console.log((0, utils_1.color)(utils_1.c.bold + utils_1.c.green, '  Cleanup complete!'));
    console.log();
}
//# sourceMappingURL=clean.js.map