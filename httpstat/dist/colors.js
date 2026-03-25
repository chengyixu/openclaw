"use strict";
// ANSI color utilities — no dependencies needed
Object.defineProperty(exports, "__esModule", { value: true });
exports.c = void 0;
exports.colorize = colorize;
exports.statusColor = statusColor;
exports.c = {
    reset: '\x1b[0m',
    bold: '\x1b[1m',
    dim: '\x1b[2m',
    underline: '\x1b[4m',
    // Foreground
    black: '\x1b[30m',
    red: '\x1b[31m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    magenta: '\x1b[35m',
    cyan: '\x1b[36m',
    white: '\x1b[37m',
    gray: '\x1b[90m',
    // Background
    bgBlack: '\x1b[40m',
    bgRed: '\x1b[41m',
    bgGreen: '\x1b[42m',
    bgYellow: '\x1b[43m',
    bgBlue: '\x1b[44m',
    bgMagenta: '\x1b[45m',
    bgCyan: '\x1b[46m',
    bgWhite: '\x1b[47m',
};
function colorize(text, ...codes) {
    return codes.join('') + text + exports.c.reset;
}
function statusColor(code) {
    if (code >= 200 && code < 300)
        return exports.c.green;
    if (code >= 300 && code < 400)
        return exports.c.yellow;
    if (code >= 400 && code < 500)
        return exports.c.red;
    if (code >= 500)
        return exports.c.bgRed + exports.c.white;
    return exports.c.white;
}
//# sourceMappingURL=colors.js.map