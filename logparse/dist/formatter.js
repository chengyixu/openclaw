"use strict";
/**
 * Output formatters — colorized, JSON, CSV
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.colorizeLevel = colorizeLevel;
exports.colorizeLine = colorizeLine;
exports.formatAsJSON = formatAsJSON;
exports.formatAsJSONL = formatAsJSONL;
exports.formatAsCSV = formatAsCSV;
function colorizeLevel(level, chalk) {
    if (!level)
        return chalk.dim('???');
    switch (level) {
        case 'emerg':
        case 'alert':
        case 'crit':
            return chalk.bgRed.white.bold(` ${level.toUpperCase()} `);
        case 'error':
            return chalk.red.bold(level.toUpperCase());
        case 'warn':
            return chalk.yellow.bold(level.toUpperCase());
        case 'notice':
            return chalk.cyan(level.toUpperCase());
        case 'info':
            return chalk.green(level.toUpperCase());
        case 'debug':
            return chalk.dim(level.toUpperCase());
        default:
            return chalk.dim(level);
    }
}
function colorizeLine(entry, chalk) {
    const parts = [];
    if (entry.timestamp) {
        parts.push(chalk.dim(entry.timestamp.toISOString()));
    }
    if (entry.level && entry.level !== 'unknown') {
        parts.push(colorizeLevel(entry.level, chalk));
    }
    if (entry.ip) {
        parts.push(chalk.magenta(entry.ip));
    }
    if (entry.method && entry.path) {
        const methodColor = entry.method === 'GET' ? chalk.green :
            entry.method === 'POST' ? chalk.yellow :
                entry.method === 'DELETE' ? chalk.red :
                    entry.method === 'PUT' ? chalk.blue : chalk.white;
        parts.push(`${methodColor(entry.method)} ${chalk.white(entry.path)}`);
    }
    if (entry.status !== undefined) {
        const s = entry.status;
        const statusColor = s >= 500 ? chalk.red.bold :
            s >= 400 ? chalk.yellow :
                s >= 300 ? chalk.cyan : chalk.green;
        parts.push(statusColor(String(s)));
    }
    if (entry.message && !entry.ip && !entry.method) {
        // For syslog/JSON entries that have a message but no HTTP fields
        if (entry.program) {
            parts.push(chalk.blue(entry.program));
        }
        parts.push(highlightKeywords(entry.message, chalk));
    }
    return parts.length > 0 ? parts.join('  ') : entry.raw;
}
function highlightKeywords(msg, chalk) {
    return msg
        .replace(/\b(error|fail|failed|failure|exception)\b/gi, chalk.red.bold('$1'))
        .replace(/\b(warn(?:ing)?)\b/gi, chalk.yellow.bold('$1'))
        .replace(/\b(success|ok|completed|started)\b/gi, chalk.green('$1'))
        .replace(/\b(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})\b/g, chalk.magenta('$1'));
}
function formatAsJSON(entries) {
    const cleaned = entries.map(e => {
        const obj = {};
        if (e.timestamp)
            obj.timestamp = e.timestamp.toISOString();
        if (e.level)
            obj.level = e.level;
        if (e.ip)
            obj.ip = e.ip;
        if (e.method)
            obj.method = e.method;
        if (e.path)
            obj.path = e.path;
        if (e.status !== undefined)
            obj.status = e.status;
        if (e.size !== undefined)
            obj.size = e.size;
        if (e.message)
            obj.message = e.message;
        if (e.host)
            obj.host = e.host;
        if (e.program)
            obj.program = e.program;
        if (e.pid !== undefined)
            obj.pid = e.pid;
        if (e.userAgent)
            obj.userAgent = e.userAgent;
        if (e.referer)
            obj.referer = e.referer;
        obj.raw = e.raw;
        return obj;
    });
    return JSON.stringify(cleaned, null, 2);
}
function formatAsJSONL(entries) {
    return entries.map(e => {
        const obj = {};
        if (e.timestamp)
            obj.timestamp = e.timestamp.toISOString();
        if (e.level)
            obj.level = e.level;
        if (e.ip)
            obj.ip = e.ip;
        if (e.method)
            obj.method = e.method;
        if (e.path)
            obj.path = e.path;
        if (e.status !== undefined)
            obj.status = e.status;
        if (e.size !== undefined)
            obj.size = e.size;
        if (e.message)
            obj.message = e.message;
        if (e.host)
            obj.host = e.host;
        if (e.program)
            obj.program = e.program;
        obj.raw = e.raw;
        return JSON.stringify(obj);
    }).join('\n');
}
function formatAsCSV(entries) {
    const headers = ['timestamp', 'level', 'ip', 'method', 'path', 'status', 'size', 'message', 'host', 'program'];
    const lines = [headers.join(',')];
    for (const e of entries) {
        const row = [
            e.timestamp ? e.timestamp.toISOString() : '',
            e.level || '',
            e.ip || '',
            e.method || '',
            csvEscape(e.path || ''),
            e.status !== undefined ? String(e.status) : '',
            e.size !== undefined ? String(e.size) : '',
            csvEscape(e.message || ''),
            e.host || '',
            e.program || '',
        ];
        lines.push(row.join(','));
    }
    return lines.join('\n');
}
function csvEscape(value) {
    if (value.includes(',') || value.includes('"') || value.includes('\n')) {
        return '"' + value.replace(/"/g, '""') + '"';
    }
    return value;
}
//# sourceMappingURL=formatter.js.map