"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.run = run;
const utils_1 = require("../utils");
const child_process_1 = require("child_process");
function run(args) {
    const image = args[0];
    const command = args[1];
    if (!image) {
        console.error((0, utils_1.color)(utils_1.c.red, 'Usage: dockerutil run <image> [command]'));
        console.error((0, utils_1.color)(utils_1.c.dim, '  Example: dockerutil run node:18 "npm test"'));
        console.error((0, utils_1.color)(utils_1.c.dim, '  Example: dockerutil run python:3.11 "python -c \\"print(1+1)\\""'));
        console.error((0, utils_1.color)(utils_1.c.dim, '  Example: dockerutil run ubuntu "cat /etc/os-release"'));
        process.exit(1);
    }
    const rm = !(0, utils_1.hasFlag)(args.slice(1), 'keep');
    const volume = (0, utils_1.parseFlag)(args.slice(1), 'volume') || (0, utils_1.parseFlag)(args.slice(1), 'v');
    const env = (0, utils_1.parseFlag)(args.slice(1), 'env') || (0, utils_1.parseFlag)(args.slice(1), 'e');
    const workdir = (0, utils_1.parseFlag)(args.slice(1), 'workdir') || (0, utils_1.parseFlag)(args.slice(1), 'w');
    (0, utils_1.header)(`Quick Run: ${image}`);
    let dockerCmd = 'docker run';
    if (rm)
        dockerCmd += ' --rm';
    dockerCmd += ' -it';
    if (volume)
        dockerCmd += ` -v "${volume}"`;
    if (env)
        dockerCmd += ` -e "${env}"`;
    if (workdir)
        dockerCmd += ` -w "${workdir}"`;
    dockerCmd += ` ${image}`;
    if (command)
        dockerCmd += ` sh -c "${command.replace(/"/g, '\\"')}"`;
    console.log((0, utils_1.color)(utils_1.c.dim, `  $ ${dockerCmd}`));
    console.log();
    try {
        (0, child_process_1.execSync)(dockerCmd, {
            stdio: 'inherit',
            maxBuffer: 50 * 1024 * 1024,
        });
    }
    catch (err) {
        if (err.status) {
            process.exit(err.status);
        }
    }
}
//# sourceMappingURL=run.js.map