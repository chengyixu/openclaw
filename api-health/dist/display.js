"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.displayDashboard = displayDashboard;
exports.displayDetailedResult = displayDetailedResult;
exports.displayJsonOutput = displayJsonOutput;
const chalk_1 = __importDefault(require("chalk"));
const cli_table3_1 = __importDefault(require("cli-table3"));
function statusColor(status) {
    if (!status)
        return chalk_1.default.red('ERR');
    if (status >= 200 && status < 300)
        return chalk_1.default.green(String(status));
    if (status >= 300 && status < 400)
        return chalk_1.default.yellow(String(status));
    if (status >= 400 && status < 500)
        return chalk_1.default.red(String(status));
    return chalk_1.default.bgRed.white(String(status));
}
function responseTimeColor(ms) {
    if (ms < 200)
        return chalk_1.default.green(`${ms}ms`);
    if (ms < 500)
        return chalk_1.default.yellow(`${ms}ms`);
    if (ms < 1000)
        return chalk_1.default.hex('#FFA500')(`${ms}ms`);
    return chalk_1.default.red(`${ms}ms`);
}
function sslExpiryColor(days) {
    if (days < 0)
        return chalk_1.default.bgRed.white(` EXPIRED `);
    if (days < 7)
        return chalk_1.default.red(`${days}d`);
    if (days < 30)
        return chalk_1.default.yellow(`${days}d`);
    return chalk_1.default.green(`${days}d`);
}
function formatBytes(bytes) {
    if (bytes === null)
        return '-';
    if (bytes < 1024)
        return `${bytes}B`;
    if (bytes < 1024 * 1024)
        return `${(bytes / 1024).toFixed(1)}KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}
function healthIcon(result) {
    if (result.error)
        return chalk_1.default.red('\u2718');
    if (result.status && result.status >= 200 && result.status < 300)
        return chalk_1.default.green('\u2714');
    if (result.status && result.status >= 300 && result.status < 400)
        return chalk_1.default.yellow('\u2192');
    return chalk_1.default.red('\u2718');
}
function displayDashboard(results) {
    console.log();
    console.log(chalk_1.default.bold.cyan('  API Health Dashboard'));
    console.log(chalk_1.default.gray('  ' + new Date().toISOString()));
    console.log();
    const table = new cli_table3_1.default({
        head: [
            chalk_1.default.white.bold(''),
            chalk_1.default.white.bold('Endpoint'),
            chalk_1.default.white.bold('Status'),
            chalk_1.default.white.bold('Time'),
            chalk_1.default.white.bold('Size'),
            chalk_1.default.white.bold('SSL Expiry'),
        ],
        style: {
            head: [],
            border: ['gray'],
        },
        colWidths: [3, 45, 10, 10, 10, 12],
        wordWrap: true,
    });
    for (const result of results) {
        const icon = healthIcon(result);
        const endpoint = result.error
            ? chalk_1.default.red(truncate(result.url, 42))
            : truncate(result.url, 42);
        const status = result.error
            ? chalk_1.default.red('ERR')
            : statusColor(result.status);
        const time = result.error
            ? chalk_1.default.red('-')
            : responseTimeColor(result.responseTime);
        const size = formatBytes(result.contentLength);
        const ssl = result.ssl
            ? sslExpiryColor(result.ssl.daysUntilExpiry)
            : chalk_1.default.gray('-');
        table.push([icon, endpoint, status, time, size, ssl]);
    }
    console.log(table.toString());
    // Summary
    const total = results.length;
    const healthy = results.filter((r) => !r.error && r.status && r.status >= 200 && r.status < 300).length;
    const avgTime = Math.round(results.reduce((sum, r) => sum + r.responseTime, 0) / results.length);
    const errors = results.filter((r) => r.error).length;
    console.log();
    console.log(`  ${chalk_1.default.bold('Summary:')} ${chalk_1.default.green(`${healthy}/${total} healthy`)}` +
        (errors > 0 ? chalk_1.default.red(` | ${errors} errors`) : '') +
        ` | avg ${responseTimeColor(avgTime)}`);
    // SSL warnings
    const sslWarnings = results.filter((r) => r.ssl && r.ssl.daysUntilExpiry < 30);
    if (sslWarnings.length > 0) {
        console.log();
        console.log(chalk_1.default.yellow.bold('  SSL Warnings:'));
        for (const r of sslWarnings) {
            if (r.ssl) {
                if (r.ssl.daysUntilExpiry < 0) {
                    console.log(chalk_1.default.red(`    \u2718 ${r.url} — SSL certificate EXPIRED`));
                }
                else {
                    console.log(chalk_1.default.yellow(`    \u26A0 ${r.url} — SSL expires in ${r.ssl.daysUntilExpiry} days`));
                }
            }
        }
    }
    console.log();
}
function displayDetailedResult(result) {
    console.log();
    console.log(chalk_1.default.bold.cyan(`  Detailed Report: ${result.url}`));
    console.log(chalk_1.default.gray('  ' + result.timestamp.toISOString()));
    console.log();
    const table = new cli_table3_1.default({
        style: { head: [], border: ['gray'] },
        colWidths: [20, 55],
    });
    table.push([chalk_1.default.bold('URL'), result.url], [chalk_1.default.bold('Status'), result.error ? chalk_1.default.red(`Error: ${result.error}`) : `${statusColor(result.status)} ${result.statusText}`], [chalk_1.default.bold('Response Time'), responseTimeColor(result.responseTime)], [chalk_1.default.bold('Content Length'), formatBytes(result.contentLength)]);
    if (result.ssl) {
        table.push([chalk_1.default.bold('SSL Issuer'), result.ssl.issuer], [chalk_1.default.bold('SSL Subject'), result.ssl.subject], [chalk_1.default.bold('SSL Valid From'), result.ssl.validFrom.toISOString().split('T')[0]], [chalk_1.default.bold('SSL Valid To'), result.ssl.validTo.toISOString().split('T')[0]], [chalk_1.default.bold('SSL Expiry'), sslExpiryColor(result.ssl.daysUntilExpiry)], [chalk_1.default.bold('TLS Protocol'), result.ssl.protocol]);
    }
    console.log(table.toString());
    // Response headers
    if (Object.keys(result.headers).length > 0) {
        console.log();
        console.log(chalk_1.default.bold('  Response Headers:'));
        const headerTable = new cli_table3_1.default({
            style: { head: [], border: ['gray'] },
            colWidths: [30, 45],
        });
        const importantHeaders = [
            'content-type',
            'server',
            'x-powered-by',
            'cache-control',
            'x-frame-options',
            'strict-transport-security',
            'content-security-policy',
            'x-content-type-options',
            'x-xss-protection',
            'access-control-allow-origin',
        ];
        for (const key of importantHeaders) {
            if (result.headers[key]) {
                headerTable.push([chalk_1.default.gray(key), truncate(result.headers[key], 42)]);
            }
        }
        if (headerTable.length > 0) {
            console.log(headerTable.toString());
        }
    }
    console.log();
}
function displayJsonOutput(results) {
    const output = results.map((r) => ({
        url: r.url,
        status: r.status,
        statusText: r.statusText,
        responseTime: r.responseTime,
        contentLength: r.contentLength,
        ssl: r.ssl
            ? {
                issuer: r.ssl.issuer,
                subject: r.ssl.subject,
                validFrom: r.ssl.validFrom.toISOString(),
                validTo: r.ssl.validTo.toISOString(),
                daysUntilExpiry: r.ssl.daysUntilExpiry,
                protocol: r.ssl.protocol,
            }
            : null,
        error: r.error,
        timestamp: r.timestamp.toISOString(),
    }));
    console.log(JSON.stringify(output, null, 2));
}
function truncate(str, max) {
    if (str.length <= max)
        return str;
    return str.substring(0, max - 3) + '...';
}
//# sourceMappingURL=display.js.map