"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatStashEntry = formatStashEntry;
exports.formatMetaEntry = formatMetaEntry;
exports.success = success;
exports.error = error;
exports.info = info;
exports.warn = warn;
exports.header = header;
// ANSI color codes
const BOLD = "\x1b[1m";
const DIM = "\x1b[2m";
const RESET = "\x1b[0m";
const GREEN = "\x1b[32m";
const YELLOW = "\x1b[33m";
const CYAN = "\x1b[36m";
const RED = "\x1b[31m";
const MAGENTA = "\x1b[35m";
function formatStashEntry(entry, meta) {
    const star = meta?.starred ? ` ${YELLOW}*${RESET}` : "";
    const name = meta
        ? `${BOLD}${GREEN}${meta.name}${RESET}`
        : `${DIM}(unnamed)${RESET}`;
    const branch = `${CYAN}${entry.branch}${RESET}`;
    const date = `${DIM}${formatRelativeDate(entry.date)}${RESET}`;
    const idx = `${DIM}stash@{${entry.index}}${RESET}`;
    return `  ${idx} ${name}${star}\n    ${branch} | ${date}\n    ${DIM}${entry.message}${RESET}`;
}
function formatMetaEntry(meta, index) {
    const star = meta.starred ? ` ${YELLOW}*${RESET}` : "";
    const name = `${BOLD}${GREEN}${meta.name}${RESET}`;
    const branch = `${CYAN}${meta.branch}${RESET}`;
    const date = `${DIM}${formatRelativeDate(meta.createdAt)}${RESET}`;
    const prefix = index !== undefined ? `  ${DIM}[${index}]${RESET} ` : "  ";
    return `${prefix}${name}${star}\n    ${branch} | ${date}`;
}
function formatRelativeDate(dateStr) {
    const date = new Date(dateStr);
    const now = Date.now();
    const diff = now - date.getTime();
    const seconds = Math.floor(diff / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);
    const weeks = Math.floor(days / 7);
    const months = Math.floor(days / 30);
    if (seconds < 60)
        return "just now";
    if (minutes < 60)
        return `${minutes}m ago`;
    if (hours < 24)
        return `${hours}h ago`;
    if (days < 7)
        return `${days}d ago`;
    if (weeks < 5)
        return `${weeks}w ago`;
    return `${months}mo ago`;
}
function success(msg) {
    console.log(`${GREEN}+${RESET} ${msg}`);
}
function error(msg) {
    console.error(`${RED}x${RESET} ${msg}`);
}
function info(msg) {
    console.log(`${CYAN}>${RESET} ${msg}`);
}
function warn(msg) {
    console.log(`${YELLOW}!${RESET} ${msg}`);
}
function header(msg) {
    console.log(`\n${BOLD}${msg}${RESET}`);
}
//# sourceMappingURL=format.js.map