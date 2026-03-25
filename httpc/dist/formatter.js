"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatStatusCode = formatStatusCode;
exports.formatTiming = formatTiming;
exports.formatSize = formatSize;
exports.formatHeaders = formatHeaders;
exports.formatJson = formatJson;
exports.formatResponse = formatResponse;
exports.formatCurl = formatCurl;
// ANSI color codes
const c = {
    reset: '\x1b[0m',
    bold: '\x1b[1m',
    dim: '\x1b[2m',
    red: '\x1b[31m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    magenta: '\x1b[35m',
    cyan: '\x1b[36m',
    white: '\x1b[37m',
    gray: '\x1b[90m',
    bgGreen: '\x1b[42m',
    bgYellow: '\x1b[43m',
    bgRed: '\x1b[41m',
};
function formatStatusCode(status) {
    if (status >= 200 && status < 300) {
        return `${c.bgGreen}${c.bold} ${status} ${c.reset}`;
    }
    else if (status >= 300 && status < 400) {
        return `${c.bgYellow}${c.bold} ${status} ${c.reset}`;
    }
    else {
        return `${c.bgRed}${c.bold} ${status} ${c.reset}`;
    }
}
function formatTiming(ms) {
    if (ms < 100) {
        return `${c.green}${ms}ms${c.reset}`;
    }
    else if (ms < 1000) {
        return `${c.yellow}${ms}ms${c.reset}`;
    }
    else {
        return `${c.red}${(ms / 1000).toFixed(2)}s${c.reset}`;
    }
}
function formatSize(bytes) {
    if (bytes < 1024)
        return `${bytes} B`;
    if (bytes < 1024 * 1024)
        return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
function formatHeaders(headers) {
    const lines = [];
    for (const [key, value] of Object.entries(headers)) {
        lines.push(`  ${c.cyan}${key}${c.reset}: ${c.dim}${value}${c.reset}`);
    }
    return lines.join('\n');
}
function formatJson(text) {
    try {
        const parsed = JSON.parse(text);
        return colorizeJson(parsed, 0);
    }
    catch {
        return text;
    }
}
function colorizeJson(value, indent) {
    const pad = '  '.repeat(indent);
    const padInner = '  '.repeat(indent + 1);
    if (value === null)
        return `${c.magenta}null${c.reset}`;
    if (value === undefined)
        return `${c.dim}undefined${c.reset}`;
    if (typeof value === 'boolean')
        return `${c.magenta}${value}${c.reset}`;
    if (typeof value === 'number')
        return `${c.yellow}${value}${c.reset}`;
    if (typeof value === 'string')
        return `${c.green}"${escapeString(value)}"${c.reset}`;
    if (Array.isArray(value)) {
        if (value.length === 0)
            return '[]';
        const items = value.map(v => `${padInner}${colorizeJson(v, indent + 1)}`);
        return `[\n${items.join(',\n')}\n${pad}]`;
    }
    if (typeof value === 'object') {
        const keys = Object.keys(value);
        if (keys.length === 0)
            return '{}';
        const entries = keys.map(k => `${padInner}${c.cyan}"${k}"${c.reset}: ${colorizeJson(value[k], indent + 1)}`);
        return `{\n${entries.join(',\n')}\n${pad}}`;
    }
    return String(value);
}
function escapeString(s) {
    return s
        .replace(/\\/g, '\\\\')
        .replace(/"/g, '\\"')
        .replace(/\n/g, '\\n')
        .replace(/\r/g, '\\r')
        .replace(/\t/g, '\\t');
}
function formatResponse(requestName, method, url, resp, showHeaders = true) {
    const lines = [];
    // Request info
    lines.push(`${c.dim}${'─'.repeat(60)}${c.reset}`);
    lines.push(`${c.bold}${method}${c.reset} ${c.blue}${url}${c.reset}`);
    if (requestName && requestName !== `${method} ${url}`) {
        lines.push(`${c.dim}# ${requestName}${c.reset}`);
    }
    lines.push('');
    // Status line
    lines.push(`${formatStatusCode(resp.status)} ${c.dim}${resp.statusText}${c.reset}  ` +
        `${c.dim}|${c.reset} ${formatTiming(resp.timing)}  ` +
        `${c.dim}|${c.reset} ${c.dim}${formatSize(resp.size)}${c.reset}`);
    lines.push('');
    // Headers
    if (showHeaders && Object.keys(resp.headers).length > 0) {
        lines.push(`${c.bold}Headers:${c.reset}`);
        lines.push(formatHeaders(resp.headers));
        lines.push('');
    }
    // Body
    if (resp.body) {
        lines.push(`${c.bold}Body:${c.reset}`);
        const contentType = Object.entries(resp.headers)
            .find(([k]) => k.toLowerCase() === 'content-type')?.[1] || '';
        if (contentType.includes('json') || resp.body.trim().startsWith('{') || resp.body.trim().startsWith('[')) {
            lines.push(formatJson(resp.body));
        }
        else {
            lines.push(resp.body);
        }
    }
    lines.push('');
    return lines.join('\n');
}
function formatCurl(method, url, headers, body) {
    const parts = ['curl'];
    if (method !== 'GET') {
        parts.push(`-X ${method}`);
    }
    for (const [key, value] of Object.entries(headers)) {
        parts.push(`-H '${key}: ${value}'`);
    }
    if (body) {
        // Escape single quotes in body
        const escapedBody = body.replace(/'/g, "'\\''");
        parts.push(`-d '${escapedBody}'`);
    }
    parts.push(`'${url}'`);
    return parts.join(' \\\n  ');
}
//# sourceMappingURL=formatter.js.map