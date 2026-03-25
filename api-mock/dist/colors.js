"use strict";
// ANSI color helpers — zero dependencies
Object.defineProperty(exports, "__esModule", { value: true });
exports.c = void 0;
exports.methodColor = methodColor;
exports.statusColor = statusColor;
function wrap(code, s) {
    return `\x1b[${code}m${s}\x1b[0m`;
}
exports.c = {
    reset: '\x1b[0m',
    bold: (s) => wrap('1', s),
    dim: (s) => wrap('2', s),
    red: (s) => wrap('31', s),
    green: (s) => wrap('32', s),
    yellow: (s) => wrap('33', s),
    blue: (s) => wrap('34', s),
    magenta: (s) => wrap('35', s),
    cyan: (s) => wrap('36', s),
    gray: (s) => wrap('90', s),
    white: (s) => wrap('37', s),
    bgRed: (s) => `\x1b[41m\x1b[37m${s}\x1b[0m`,
    bgGreen: (s) => `\x1b[42m\x1b[30m${s}\x1b[0m`,
    bgYellow: (s) => `\x1b[43m\x1b[30m${s}\x1b[0m`,
    bgBlue: (s) => `\x1b[44m\x1b[37m${s}\x1b[0m`,
    bgCyan: (s) => `\x1b[46m\x1b[30m${s}\x1b[0m`,
};
function methodColor(method) {
    switch (method.toUpperCase()) {
        case 'GET': return exports.c.green(method);
        case 'POST': return exports.c.yellow(method);
        case 'PUT': return exports.c.blue(method);
        case 'PATCH': return exports.c.cyan(method);
        case 'DELETE': return exports.c.red(method);
        default: return exports.c.white(method);
    }
}
function statusColor(status) {
    if (status < 300)
        return exports.c.green(String(status));
    if (status < 400)
        return exports.c.yellow(String(status));
    if (status < 500)
        return exports.c.red(String(status));
    return exports.c.bgRed(` ${status} `);
}
//# sourceMappingURL=colors.js.map