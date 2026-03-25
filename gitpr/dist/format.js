"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.bold = bold;
exports.dim = dim;
exports.green = green;
exports.red = red;
exports.yellow = yellow;
exports.blue = blue;
exports.cyan = cyan;
exports.magenta = magenta;
exports.gray = gray;
exports.stateColor = stateColor;
exports.checkColor = checkColor;
exports.table = table;
exports.heading = heading;
const COLORS = {
    reset: "\x1b[0m",
    bold: "\x1b[1m",
    dim: "\x1b[2m",
    red: "\x1b[31m",
    green: "\x1b[32m",
    yellow: "\x1b[33m",
    blue: "\x1b[34m",
    magenta: "\x1b[35m",
    cyan: "\x1b[36m",
    white: "\x1b[37m",
    gray: "\x1b[90m",
};
function bold(s) {
    return `${COLORS.bold}${s}${COLORS.reset}`;
}
function dim(s) {
    return `${COLORS.dim}${s}${COLORS.reset}`;
}
function green(s) {
    return `${COLORS.green}${s}${COLORS.reset}`;
}
function red(s) {
    return `${COLORS.red}${s}${COLORS.reset}`;
}
function yellow(s) {
    return `${COLORS.yellow}${s}${COLORS.reset}`;
}
function blue(s) {
    return `${COLORS.blue}${s}${COLORS.reset}`;
}
function cyan(s) {
    return `${COLORS.cyan}${s}${COLORS.reset}`;
}
function magenta(s) {
    return `${COLORS.magenta}${s}${COLORS.reset}`;
}
function gray(s) {
    return `${COLORS.gray}${s}${COLORS.reset}`;
}
function stateColor(state) {
    switch (state.toUpperCase()) {
        case "OPEN":
            return green(state);
        case "CLOSED":
            return red(state);
        case "MERGED":
            return magenta(state);
        case "DRAFT":
            return gray(state);
        default:
            return state;
    }
}
function checkColor(status) {
    switch (status.toUpperCase()) {
        case "SUCCESS":
        case "PASS":
        case "COMPLETED":
            return green(status);
        case "FAILURE":
        case "FAIL":
        case "ERROR":
            return red(status);
        case "PENDING":
        case "IN_PROGRESS":
        case "QUEUED":
            return yellow(status);
        default:
            return status;
    }
}
function table(rows, padding = 2) {
    if (rows.length === 0)
        return "";
    const colWidths = [];
    for (const row of rows) {
        for (let i = 0; i < row.length; i++) {
            const stripped = stripAnsi(row[i]);
            colWidths[i] = Math.max(colWidths[i] || 0, stripped.length);
        }
    }
    return rows
        .map((row) => row
        .map((cell, i) => {
        const stripped = stripAnsi(cell);
        const pad = colWidths[i] - stripped.length + padding;
        return cell + " ".repeat(Math.max(pad, 0));
    })
        .join("")
        .trimEnd())
        .join("\n");
}
function stripAnsi(s) {
    return s.replace(/\x1b\[[0-9;]*m/g, "");
}
function heading(s) {
    return `\n${bold(s)}\n${"─".repeat(stripAnsi(s).length)}`;
}
//# sourceMappingURL=format.js.map