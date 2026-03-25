"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.logs = logs;
const utils_1 = require("../utils");
function logs(args) {
    const container = args[0];
    if (!container) {
        console.error((0, utils_1.color)(utils_1.c.red, 'Usage: dockerutil logs <container> [--tail N] [--follow] [--since TIME] [--timestamps]'));
        process.exit(1);
    }
    const tail = (0, utils_1.parseFlag)(args.slice(1), 'tail', '100');
    const follow = (0, utils_1.hasFlag)(args.slice(1), 'follow') || (0, utils_1.hasFlag)(args.slice(1), 'f');
    const since = (0, utils_1.parseFlag)(args.slice(1), 'since');
    const timestamps = (0, utils_1.hasFlag)(args.slice(1), 'timestamps') || (0, utils_1.hasFlag)(args.slice(1), 't');
    (0, utils_1.header)(`Logs: ${container}`);
    const dockerArgs = ['logs'];
    if (tail)
        dockerArgs.push('--tail', tail);
    if (follow)
        dockerArgs.push('--follow');
    if (since)
        dockerArgs.push('--since', since);
    if (timestamps)
        dockerArgs.push('--timestamps');
    dockerArgs.push(container);
    const child = (0, utils_1.dockerSpawn)(dockerArgs, { stdio: ['inherit', 'pipe', 'pipe'] });
    const formatLine = (line, isErr) => {
        // Colorize log levels
        let formatted = line;
        if (/\b(ERROR|FATAL|CRITICAL|PANIC)\b/i.test(line)) {
            formatted = (0, utils_1.color)(utils_1.c.red, line);
        }
        else if (/\b(WARN|WARNING)\b/i.test(line)) {
            formatted = (0, utils_1.color)(utils_1.c.yellow, line);
        }
        else if (/\b(INFO)\b/i.test(line)) {
            formatted = (0, utils_1.color)(utils_1.c.green, line);
        }
        else if (/\b(DEBUG|TRACE)\b/i.test(line)) {
            formatted = (0, utils_1.color)(utils_1.c.gray, line);
        }
        else if (isErr) {
            formatted = (0, utils_1.color)(utils_1.c.red, line);
        }
        return formatted;
    };
    let stdoutBuf = '';
    child.stdout?.on('data', (data) => {
        stdoutBuf += data.toString();
        const lines = stdoutBuf.split('\n');
        stdoutBuf = lines.pop() || '';
        for (const line of lines) {
            console.log(formatLine(line, false));
        }
    });
    let stderrBuf = '';
    child.stderr?.on('data', (data) => {
        stderrBuf += data.toString();
        const lines = stderrBuf.split('\n');
        stderrBuf = lines.pop() || '';
        for (const line of lines) {
            console.error(formatLine(line, true));
        }
    });
    child.on('close', (code) => {
        if (stdoutBuf)
            console.log(formatLine(stdoutBuf, false));
        if (stderrBuf)
            console.error(formatLine(stderrBuf, true));
        process.exit(code || 0);
    });
}
//# sourceMappingURL=logs.js.map