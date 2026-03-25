"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.colors = void 0;
exports.padRight = padRight;
exports.truncate = truncate;
// Chalk v5 is ESM-only, so we use a simple color implementation for CommonJS compatibility
const supportsColor = process.stdout.isTTY && process.env.TERM !== 'dumb' && !process.env.NO_COLOR;
function colorize(code, text) {
    if (!supportsColor)
        return text;
    return `\x1b[${code}m${text}\x1b[0m`;
}
exports.colors = {
    green: (t) => colorize(32, t),
    yellow: (t) => colorize(33, t),
    red: (t) => colorize(31, t),
    cyan: (t) => colorize(36, t),
    gray: (t) => colorize(90, t),
    bold: (t) => colorize(1, t),
    dim: (t) => colorize(2, t),
    magenta: (t) => colorize(35, t),
    white: (t) => colorize(37, t),
};
function padRight(str, len) {
    if (str.length >= len)
        return str;
    return str + ' '.repeat(len - str.length);
}
function truncate(str, max) {
    if (str.length <= max)
        return str;
    return str.substring(0, max - 1) + '\u2026';
}
//# sourceMappingURL=format.js.map