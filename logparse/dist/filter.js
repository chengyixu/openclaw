"use strict";
/**
 * Filtering engine — date range, level, regex search
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.matchesFilter = matchesFilter;
exports.filterEntries = filterEntries;
exports.parseDate = parseDate;
const LEVEL_SEVERITY = {
    debug: 0,
    info: 1,
    notice: 2,
    warn: 3,
    error: 4,
    crit: 5,
    alert: 6,
    emerg: 7,
    unknown: -1,
};
function matchesLevel(entryLevel, filterLevel) {
    if (!entryLevel || entryLevel === 'unknown')
        return false;
    return LEVEL_SEVERITY[entryLevel] >= LEVEL_SEVERITY[filterLevel];
}
function matchesLevels(entryLevel, filterLevels) {
    if (!entryLevel)
        return false;
    return filterLevels.includes(entryLevel);
}
function matchesFilter(entry, options) {
    let matches = true;
    // Date range
    if (options.from && entry.timestamp) {
        if (entry.timestamp < options.from)
            matches = false;
    }
    if (options.to && entry.timestamp) {
        if (entry.timestamp > options.to)
            matches = false;
    }
    // Level (minimum severity)
    if (options.level && !matchesLevel(entry.level, options.level)) {
        matches = false;
    }
    // Exact levels
    if (options.levels && !matchesLevels(entry.level, options.levels)) {
        matches = false;
    }
    // Regex on raw line
    if (options.regex && !options.regex.test(entry.raw)) {
        matches = false;
    }
    // IP filter
    if (options.ip && entry.ip !== options.ip) {
        matches = false;
    }
    // Method filter
    if (options.method && entry.method?.toUpperCase() !== options.method.toUpperCase()) {
        matches = false;
    }
    // Status code
    if (options.status !== undefined && entry.status !== options.status) {
        matches = false;
    }
    // Status range
    if (options.statusRange) {
        const [min, max] = options.statusRange;
        if (entry.status === undefined || entry.status < min || entry.status > max) {
            matches = false;
        }
    }
    // Path contains
    if (options.path && entry.path && !entry.path.includes(options.path)) {
        matches = false;
    }
    // Invert match
    if (options.invert) {
        matches = !matches;
    }
    return matches;
}
function filterEntries(entries, options) {
    return entries.filter(entry => matchesFilter(entry, options));
}
function parseDate(dateStr) {
    // Support: 2026-03-20, 2026-03-20T14:30:00, "yesterday", "today", relative like "-1h", "-30m", "-7d"
    const now = new Date();
    if (dateStr === 'today') {
        return new Date(now.getFullYear(), now.getMonth(), now.getDate());
    }
    if (dateStr === 'yesterday') {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        d.setDate(d.getDate() - 1);
        return d;
    }
    // Relative: -1h, -30m, -7d, -2w
    const relMatch = dateStr.match(/^-(\d+)([smhdw])$/);
    if (relMatch) {
        const amount = parseInt(relMatch[1]);
        const unit = relMatch[2];
        const d = new Date(now);
        switch (unit) {
            case 's':
                d.setSeconds(d.getSeconds() - amount);
                break;
            case 'm':
                d.setMinutes(d.getMinutes() - amount);
                break;
            case 'h':
                d.setHours(d.getHours() - amount);
                break;
            case 'd':
                d.setDate(d.getDate() - amount);
                break;
            case 'w':
                d.setDate(d.getDate() - amount * 7);
                break;
        }
        return d;
    }
    // ISO date or datetime
    const parsed = new Date(dateStr);
    if (!isNaN(parsed.getTime()))
        return parsed;
    throw new Error(`Cannot parse date: "${dateStr}". Use ISO format (2026-03-20), relative (-1h, -7d), or keywords (today, yesterday).`);
}
//# sourceMappingURL=filter.js.map