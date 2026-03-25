"use strict";
/**
 * Minimal ANSI color helpers — no dependencies.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.colors = void 0;
exports.timestamp = timestamp;
exports.log = log;
exports.logError = logError;
const ESC = '\x1b[';
const RESET = `${ESC}0m`;
function wrap(code, text) {
    return `${ESC}${code}m${text}${RESET}`;
}
exports.colors = {
    red: (t) => wrap('31', t),
    green: (t) => wrap('32', t),
    yellow: (t) => wrap('33', t),
    blue: (t) => wrap('34', t),
    magenta: (t) => wrap('35', t),
    cyan: (t) => wrap('36', t),
    gray: (t) => wrap('90', t),
    bold: (t) => wrap('1', t),
    dim: (t) => wrap('2', t),
};
function timestamp() {
    const now = new Date();
    const h = String(now.getHours()).padStart(2, '0');
    const m = String(now.getMinutes()).padStart(2, '0');
    const s = String(now.getSeconds()).padStart(2, '0');
    const ms = String(now.getMilliseconds()).padStart(3, '0');
    return exports.colors.gray(`[${h}:${m}:${s}.${ms}]`);
}
function log(message) {
    console.log(`${timestamp()} ${message}`);
}
function logError(message) {
    console.error(`${timestamp()} ${exports.colors.red(message)}`);
}
//# sourceMappingURL=colors.js.map