"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatResults = formatResults;
exports.showProgress = showProgress;
exports.clearProgress = clearProgress;
exports.printBanner = printBanner;
exports.printHelp = printHelp;
// ANSI color codes
const colors = {
    reset: '\x1b[0m',
    bold: '\x1b[1m',
    dim: '\x1b[2m',
    green: '\x1b[32m',
    red: '\x1b[31m',
    yellow: '\x1b[33m',
    cyan: '\x1b[36m',
    gray: '\x1b[90m',
    white: '\x1b[37m',
    bgGreen: '\x1b[42m',
    bgRed: '\x1b[41m',
};
function c(color, text) {
    return `${colors[color]}${text}${colors.reset}`;
}
/**
 * Format scan results as a pretty table
 */
function formatResults(results, processMap, options = {}) {
    const { showClosed = false, showHeaders = true, json = false } = options;
    if (json) {
        return formatJson(results, processMap);
    }
    const openPorts = results.filter((r) => r.open);
    const closedPorts = results.filter((r) => !r.open);
    const lines = [];
    // Header
    lines.push('');
    lines.push(c('bold', '  PORT SCAN RESULTS'));
    lines.push(c('gray', `  ${'─'.repeat(60)}`));
    lines.push('');
    if (openPorts.length === 0) {
        lines.push(c('yellow', '  No open ports found.'));
        lines.push('');
        return lines.join('\n');
    }
    // Open ports
    lines.push(c('green', `  ${openPorts.length} open port${openPorts.length === 1 ? '' : 's'} found`) +
        c('gray', ` (${results.length} scanned)`));
    lines.push('');
    // Table header
    lines.push(c('gray', '  PORT     STATE    TIME     PROCESS              SERVICE'));
    lines.push(c('gray', `  ${'─'.repeat(60)}`));
    for (const result of openPorts) {
        const portStr = String(result.port).padEnd(8);
        const stateStr = c('green', 'OPEN'.padEnd(8));
        const timeStr = c('cyan', `${result.responseTime}ms`.padEnd(8));
        const proc = processMap.get(result.port);
        let procStr = c('gray', '-'.padEnd(20));
        if (proc) {
            const procText = `${proc.name} (${proc.pid})`;
            procStr = c('yellow', procText.padEnd(20));
        }
        const serviceStr = result.service ? c('white', result.service) : c('gray', '-');
        lines.push(`  ${c('bold', portStr)} ${stateStr} ${timeStr} ${procStr} ${serviceStr}`);
        // Show HTTP headers if available
        if (showHeaders && result.httpHeaders) {
            const importantHeaders = ['server', 'x-powered-by', 'content-type'];
            for (const hdr of importantHeaders) {
                if (result.httpHeaders[hdr]) {
                    lines.push(c('gray', `           ├─ ${hdr}: ${result.httpHeaders[hdr]}`));
                }
            }
        }
    }
    // Closed ports summary
    if (showClosed && closedPorts.length > 0) {
        lines.push('');
        lines.push(c('gray', `  ${closedPorts.length} closed port${closedPorts.length === 1 ? '' : 's'}`));
    }
    lines.push('');
    lines.push(c('gray', `  ${'─'.repeat(60)}`));
    lines.push(c('gray', `  Scan completed in ${formatDuration(results)}`));
    lines.push('');
    return lines.join('\n');
}
/**
 * Format results as JSON
 */
function formatJson(results, processMap) {
    const output = results
        .filter((r) => r.open)
        .map((r) => {
        const proc = processMap.get(r.port);
        return {
            port: r.port,
            open: r.open,
            responseTime: r.responseTime,
            service: r.service || null,
            process: proc
                ? { name: proc.name, pid: proc.pid, user: proc.user || null }
                : null,
            httpHeaders: r.httpHeaders || null,
        };
    });
    return JSON.stringify(output, null, 2);
}
/**
 * Calculate total scan duration from results
 */
function formatDuration(results) {
    const total = results.reduce((sum, r) => sum + r.responseTime, 0);
    if (total < 1000)
        return `${total}ms`;
    return `${(total / 1000).toFixed(1)}s`;
}
/**
 * Show a progress indicator
 */
function showProgress(current, total, open) {
    const pct = Math.round((current / total) * 100);
    const bar = '█'.repeat(Math.round(pct / 2.5)) + '░'.repeat(40 - Math.round(pct / 2.5));
    process.stderr.write(`\r  ${c('cyan', bar)} ${pct}% (${current}/${total}) ${c('green', `${open} open`)}  `);
}
/**
 * Clear the progress line
 */
function clearProgress() {
    process.stderr.write('\r' + ' '.repeat(80) + '\r');
}
/**
 * Print the banner
 */
function printBanner() {
    console.log('');
    console.log(c('cyan', '  ┌─────────────────────────────────────┐'));
    console.log(c('cyan', '  │') + c('bold', '  dev-portscan') + c('gray', ' v1.0.0') + c('cyan', '               │'));
    console.log(c('cyan', '  │') + c('gray', '  Fast localhost port scanner') + c('cyan', '        │'));
    console.log(c('cyan', '  └─────────────────────────────────────┘'));
}
/**
 * Print usage/help
 */
function printHelp() {
    printBanner();
    console.log('');
    console.log(c('bold', '  USAGE'));
    console.log(c('gray', '  ─────────────────────────────────────'));
    console.log(`  ${c('cyan', 'portscan')}                     Scan top dev ports`);
    console.log(`  ${c('cyan', 'portscan')} ${c('yellow', '3000-9000')}            Scan port range`);
    console.log(`  ${c('cyan', 'portscan')} ${c('yellow', '80,443,8080')}          Scan specific ports`);
    console.log(`  ${c('cyan', 'portscan')} ${c('yellow', '--dev')}                Quick scan common dev ports`);
    console.log('');
    console.log(c('bold', '  OPTIONS'));
    console.log(c('gray', '  ─────────────────────────────────────'));
    console.log(`  ${c('yellow', '--dev')}                         Quick scan (26 common dev ports)`);
    console.log(`  ${c('yellow', '--all')}                         Show closed ports too`);
    console.log(`  ${c('yellow', '--no-headers')}                  Skip HTTP header detection`);
    console.log(`  ${c('yellow', '--no-process')}                  Skip process lookup`);
    console.log(`  ${c('yellow', '--json')}                        JSON output`);
    console.log(`  ${c('yellow', '--timeout')} ${c('gray', '<ms>')}                Connection timeout (default: 1000)`);
    console.log(`  ${c('yellow', '--concurrency')} ${c('gray', '<n>')}            Max concurrent scans (default: 100)`);
    console.log(`  ${c('yellow', '-h, --help')}                    Show this help`);
    console.log(`  ${c('yellow', '-v, --version')}                 Show version`);
    console.log('');
    console.log(c('bold', '  EXAMPLES'));
    console.log(c('gray', '  ─────────────────────────────────────'));
    console.log(`  ${c('gray', '$')} portscan                       ${c('dim', '# Scan top 65 dev ports')}`);
    console.log(`  ${c('gray', '$')} portscan --dev                  ${c('dim', '# Quick scan 26 ports')}`);
    console.log(`  ${c('gray', '$')} portscan 3000-3010              ${c('dim', '# Scan range')}`);
    console.log(`  ${c('gray', '$')} portscan 3000,5173,8080         ${c('dim', '# Scan specific ports')}`);
    console.log(`  ${c('gray', '$')} portscan 1-65535 --concurrency 500  ${c('dim', '# Full scan, fast')}`);
    console.log(`  ${c('gray', '$')} portscan --json | jq            ${c('dim', '# Pipe JSON output')}`);
    console.log('');
}
//# sourceMappingURL=output.js.map