"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.displayResult = displayResult;
exports.displayMultiResult = displayMultiResult;
exports.displayCompare = displayCompare;
exports.displayJsonResult = displayJsonResult;
const colors_1 = require("./colors");
const BAR_WIDTH = 40;
function formatMs(ms) {
    if (ms < 1)
        return `${(ms * 1000).toFixed(0)}us`;
    if (ms < 1000)
        return `${ms.toFixed(1)}ms`;
    return `${(ms / 1000).toFixed(2)}s`;
}
function formatBytes(bytes) {
    if (bytes < 1024)
        return `${bytes} B`;
    if (bytes < 1024 * 1024)
        return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
function makeBar(width, color) {
    return color + '\u2588'.repeat(Math.max(1, Math.round(width))) + colors_1.c.reset;
}
function makeWaterfallBar(offset, width, color) {
    const spaces = ' '.repeat(Math.max(0, Math.round(offset)));
    const bar = color + '\u2588'.repeat(Math.max(1, Math.round(width))) + colors_1.c.reset;
    return spaces + bar;
}
function displayResult(result) {
    const t = result.timing;
    const total = t.total;
    // Header
    console.log();
    console.log((0, colors_1.colorize)('  httpstat', colors_1.c.bold, colors_1.c.cyan) + (0, colors_1.colorize)(' - HTTP request timing visualization', colors_1.c.dim));
    console.log((0, colors_1.colorize)('  ' + '\u2500'.repeat(50), colors_1.c.dim));
    console.log();
    // Request info
    const sc = (0, colors_1.statusColor)(result.statusCode);
    console.log(`  ${(0, colors_1.colorize)(result.method, colors_1.c.bold, colors_1.c.white)} ${(0, colors_1.colorize)(result.url, colors_1.c.underline, colors_1.c.cyan)}`);
    if (result.ip) {
        console.log(`  ${(0, colors_1.colorize)('Connected to', colors_1.c.dim)} ${(0, colors_1.colorize)(result.ip, colors_1.c.white)}`);
    }
    console.log();
    // Status
    console.log(`  ${(0, colors_1.colorize)('Status:', colors_1.c.dim)} ${(0, colors_1.colorize)(String(result.statusCode) + ' ' + result.statusText, colors_1.c.bold, sc)}`);
    console.log();
    // Redirect chain
    if (result.redirectChain.length > 0) {
        console.log((0, colors_1.colorize)('  Redirect Chain:', colors_1.c.bold, colors_1.c.yellow));
        for (const redir of result.redirectChain) {
            console.log(`    ${(0, colors_1.colorize)(String(redir.statusCode), colors_1.c.yellow)} ${(0, colors_1.colorize)(redir.url, colors_1.c.dim)} ${(0, colors_1.colorize)('\u2192', colors_1.c.yellow)} ${redir.location} ${(0, colors_1.colorize)('(' + formatMs(redir.timing) + ')', colors_1.c.dim)}`);
        }
        console.log();
    }
    // Timing waterfall
    console.log((0, colors_1.colorize)('  Timing Breakdown:', colors_1.c.bold, colors_1.c.white));
    console.log();
    const phases = [
        { name: 'DNS Lookup', duration: t.dnsLookup, start: t.dnsStart, color: colors_1.c.cyan, label: 'dns' },
        { name: 'TCP Connect', duration: t.tcpConnect, start: t.tcpStart, color: colors_1.c.green, label: 'tcp' },
        { name: 'TLS Handshake', duration: t.tlsHandshake, start: t.tlsStart, color: colors_1.c.yellow, label: 'tls' },
        { name: 'Server Processing', duration: t.serverProcessing, start: t.serverStart, color: colors_1.c.magenta, label: 'server' },
        { name: 'Content Transfer', duration: t.contentTransfer, start: t.transferStart, color: colors_1.c.blue, label: 'transfer' },
    ];
    // Filter out zero-duration phases (e.g., TLS for HTTP)
    const activePhases = phases.filter(p => p.duration > 0.01);
    const nameWidth = 20;
    const timeWidth = 10;
    for (const phase of activePhases) {
        const barOffset = total > 0 ? (phase.start / total) * BAR_WIDTH : 0;
        const barWidth = total > 0 ? (phase.duration / total) * BAR_WIDTH : 1;
        const paddedName = phase.name.padEnd(nameWidth);
        const paddedTime = formatMs(phase.duration).padStart(timeWidth);
        console.log(`  ${(0, colors_1.colorize)(paddedName, colors_1.c.dim)} ${makeWaterfallBar(barOffset, barWidth, phase.color)} ${(0, colors_1.colorize)(paddedTime, colors_1.c.bold, phase.color)}`);
    }
    console.log();
    console.log((0, colors_1.colorize)('  ' + '\u2500'.repeat(nameWidth + BAR_WIDTH + timeWidth + 4), colors_1.c.dim));
    // Total
    console.log(`  ${'Total'.padEnd(nameWidth)} ${makeBar(BAR_WIDTH, colors_1.c.white)} ${(0, colors_1.colorize)(formatMs(total).padStart(timeWidth), colors_1.c.bold, colors_1.c.white)}`);
    console.log();
    // Composed timing (like httpstat python)
    const namelookup = t.dnsLookup;
    const connect = namelookup + t.tcpConnect;
    const pretransfer = connect + t.tlsHandshake;
    const starttransfer = pretransfer + t.serverProcessing;
    console.log((0, colors_1.colorize)('  Composed Timing:', colors_1.c.bold, colors_1.c.white));
    console.log(`    ${(0, colors_1.colorize)('namelookup:', colors_1.c.cyan)}   ${(0, colors_1.colorize)(formatMs(namelookup).padStart(8), colors_1.c.bold)}`);
    console.log(`    ${(0, colors_1.colorize)('connect:', colors_1.c.green)}      ${(0, colors_1.colorize)(formatMs(connect).padStart(8), colors_1.c.bold)}`);
    console.log(`    ${(0, colors_1.colorize)('pretransfer:', colors_1.c.yellow)} ${(0, colors_1.colorize)(formatMs(pretransfer).padStart(8), colors_1.c.bold)}`);
    console.log(`    ${(0, colors_1.colorize)('starttransfer:', colors_1.c.magenta)} ${(0, colors_1.colorize)(formatMs(starttransfer).padStart(8), colors_1.c.bold)}`);
    console.log(`    ${(0, colors_1.colorize)('total:', colors_1.c.white)}         ${(0, colors_1.colorize)(formatMs(total).padStart(8), colors_1.c.bold)}`);
    console.log();
    // Response headers
    console.log((0, colors_1.colorize)('  Response Headers:', colors_1.c.bold, colors_1.c.white));
    const headerKeys = Object.keys(result.headers);
    for (const key of headerKeys) {
        console.log(`    ${(0, colors_1.colorize)(key + ':', colors_1.c.cyan)} ${(0, colors_1.colorize)(result.headers[key], colors_1.c.dim)}`);
    }
    console.log();
    // Body info
    console.log(`  ${(0, colors_1.colorize)('Body:', colors_1.c.dim)} ${(0, colors_1.colorize)(formatBytes(result.bodySize), colors_1.c.bold)} received`);
    console.log();
}
function displayMultiResult(results) {
    const timings = results.map(r => r.timing);
    const avg = (fn) => timings.reduce((sum, t) => sum + fn(t), 0) / timings.length;
    const min = (fn) => Math.min(...timings.map(fn));
    const max = (fn) => Math.max(...timings.map(fn));
    console.log();
    console.log((0, colors_1.colorize)(`  Timing Statistics (${results.length} requests):`, colors_1.c.bold, colors_1.c.white));
    console.log();
    const phases = [
        { name: 'DNS Lookup', fn: t => t.dnsLookup, color: colors_1.c.cyan },
        { name: 'TCP Connect', fn: t => t.tcpConnect, color: colors_1.c.green },
        { name: 'TLS Handshake', fn: t => t.tlsHandshake, color: colors_1.c.yellow },
        { name: 'Server Processing', fn: t => t.serverProcessing, color: colors_1.c.magenta },
        { name: 'Content Transfer', fn: t => t.contentTransfer, color: colors_1.c.blue },
        { name: 'Total', fn: t => t.total, color: colors_1.c.white },
    ];
    const nameWidth = 20;
    const header = `  ${'Phase'.padEnd(nameWidth)} ${'Min'.padStart(10)} ${'Avg'.padStart(10)} ${'Max'.padStart(10)}`;
    console.log((0, colors_1.colorize)(header, colors_1.c.dim));
    console.log((0, colors_1.colorize)('  ' + '\u2500'.repeat(nameWidth + 33), colors_1.c.dim));
    for (const phase of phases) {
        if (avg(phase.fn) < 0.01 && phase.name !== 'Total')
            continue;
        const line = `  ${phase.name.padEnd(nameWidth)} ${formatMs(min(phase.fn)).padStart(10)} ${formatMs(avg(phase.fn)).padStart(10)} ${formatMs(max(phase.fn)).padStart(10)}`;
        console.log((0, colors_1.colorize)(line, phase.color));
    }
    console.log();
}
function displayCompare(result1, result2) {
    console.log();
    console.log((0, colors_1.colorize)('  URL Comparison:', colors_1.c.bold, colors_1.c.white));
    console.log((0, colors_1.colorize)('  ' + '\u2500'.repeat(70), colors_1.c.dim));
    console.log();
    const nameWidth = 20;
    const colWidth = 15;
    // Header row
    console.log(`  ${'Phase'.padEnd(nameWidth)} ${(0, colors_1.colorize)(truncate(result1.url, colWidth).padStart(colWidth), colors_1.c.cyan)} ${(0, colors_1.colorize)(truncate(result2.url, colWidth).padStart(colWidth), colors_1.c.green)} ${'Delta'.padStart(colWidth)}`);
    console.log((0, colors_1.colorize)('  ' + '\u2500'.repeat(nameWidth + colWidth * 3 + 3), colors_1.c.dim));
    const phases = [
        { name: 'DNS Lookup', fn: t => t.dnsLookup },
        { name: 'TCP Connect', fn: t => t.tcpConnect },
        { name: 'TLS Handshake', fn: t => t.tlsHandshake },
        { name: 'Server Processing', fn: t => t.serverProcessing },
        { name: 'Content Transfer', fn: t => t.contentTransfer },
        { name: 'Total', fn: t => t.total },
    ];
    for (const phase of phases) {
        const v1 = phase.fn(result1.timing);
        const v2 = phase.fn(result2.timing);
        if (v1 < 0.01 && v2 < 0.01 && phase.name !== 'Total')
            continue;
        const diff = v2 - v1;
        const diffColor = diff > 0 ? colors_1.c.red : colors_1.c.green;
        const diffStr = (diff > 0 ? '+' : '') + formatMs(diff);
        console.log(`  ${phase.name.padEnd(nameWidth)} ${(0, colors_1.colorize)(formatMs(v1).padStart(colWidth), colors_1.c.cyan)} ${(0, colors_1.colorize)(formatMs(v2).padStart(colWidth), colors_1.c.green)} ${(0, colors_1.colorize)(diffStr.padStart(colWidth), diffColor)}`);
    }
    console.log();
    // Status codes
    const sc1 = (0, colors_1.statusColor)(result1.statusCode);
    const sc2 = (0, colors_1.statusColor)(result2.statusCode);
    console.log(`  ${'Status'.padEnd(nameWidth)} ${(0, colors_1.colorize)(String(result1.statusCode).padStart(colWidth), sc1)} ${(0, colors_1.colorize)(String(result2.statusCode).padStart(colWidth), sc2)}`);
    console.log(`  ${'Size'.padEnd(nameWidth)} ${formatBytes(result1.bodySize).padStart(colWidth)} ${formatBytes(result2.bodySize).padStart(colWidth)}`);
    console.log();
}
function truncate(str, max) {
    if (str.length <= max)
        return str;
    return str.slice(0, max - 3) + '...';
}
function displayJsonResult(result) {
    const output = {
        url: result.url,
        method: result.method,
        status: {
            code: result.statusCode,
            text: result.statusText,
        },
        timing: {
            dnsLookup: round(result.timing.dnsLookup),
            tcpConnect: round(result.timing.tcpConnect),
            tlsHandshake: round(result.timing.tlsHandshake),
            serverProcessing: round(result.timing.serverProcessing),
            contentTransfer: round(result.timing.contentTransfer),
            total: round(result.timing.total),
        },
        headers: result.headers,
        bodySize: result.bodySize,
        ip: result.ip,
        redirectChain: result.redirectChain,
    };
    console.log(JSON.stringify(output, null, 2));
}
function round(n) {
    return Math.round(n * 100) / 100;
}
//# sourceMappingURL=display.js.map